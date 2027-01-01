<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Jokeren voor twee tot en met zes spelers, zie docs/jokeren.md.
 *
 * Een beurt: pak een kaart van de stok of de aflegstapel, leg neer, leg aan of ruil jokers, en gooi een
 * kaart weg. Wie zijn kaarten kwijt is wint de ronde; de anderen krijgen strafpunten.
 */
final class Jokeren implements EventedGame
{
    private const CHOICES = [
        'opening' => ['suit40', 'any40', 'any30', 'free', 'contract'],
        'pile' => ['free', 'opened'],
        'swap' => ['on', 'off'],
        'goOut' => ['discard', 'free'],
        'penalty' => ['points', 'points50', 'cards'],
        'double' => ['off', 'on'],
        'end' => ['rounds5', 'rounds10', 'points250', 'points500'],
    ];
    private const HAND = 13;
    /** Is de stok op en heeft iedereen al zo vaak gespeeld, dan stopt de ronde zonder winnaar. */
    public const MAX_TURNS = 30;

    public function slug(): string
    {
        return 'jokeren';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 6;
    }

    public function settingsSchema(): array
    {
        return array_map(
            static fn (string $key, array $choices): array => ['key' => $key, 'type' => 'choice', 'default' => $choices[0], 'choices' => $choices],
            array_keys(self::CHOICES),
            array_values(self::CHOICES)
        );
    }

    public function normalizeSettings(array $settings): array
    {
        $normal = [];
        foreach (self::CHOICES as $key => $choices) {
            $normal[$key] = $settings[$key] ?? $choices[0];
            if (!in_array($normal[$key], $choices, true)) {
                throw new InvalidArgumentException("Ongeldige waarde voor $key.");
            }
        }

        return $normal;
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $seats = array_values($seatNos);
        $events = [];
        $state = $this->newRound([
            'settings' => $this->normalizeSettings($settings),
            'players' => $seats,
            'totals' => array_fill(0, count($seats), 0),
            'round' => 0,
        ], $rng->int(0, count($seats) - 1), $rng, $events);

        return new GameStep($state, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function newRound(array $state, int $starter, Rng $rng, array &$events): array
    {
        $deck = $rng->shuffle(JokerMelds::deck());
        $hands = [];
        foreach (array_keys($state['players']) as $player) {
            $hands[$player] = JokerMelds::sort(array_splice($deck, 0, self::HAND));
        }
        $pile = [array_pop($deck)];
        $round = $state['round'] + 1;
        $events[] = ['type' => 'dealt', 'round' => $round, 'starter' => $state['players'][$starter], 'top' => $pile[0]];

        return [
            ...$state,
            'round' => $round,
            'phase' => 'draw',
            'starter' => $starter,
            'turn' => $starter,
            'turns' => 0,
            'stock' => $deck,
            'pile' => $pile,
            'hands' => $hands,
            'opened' => array_fill(0, count($hands), false),
            'openedNow' => false,
            'taken' => null,
            'melds' => [],
        ];
    }

    public function activeSeats(array $state): array
    {
        return $state['phase'] === 'over' ? [] : [$state['players'][$state['turn']]];
    }

    public function isFreeMove(array $state, array $move): bool
    {
        return false;
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        return $this->applyStep($state, $seatNo, $move, $rng, 0)->state;
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        if (!in_array($seatNo, $this->activeSeats($state), true)) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        $events = [];
        $type = $move['type'] ?? null;
        $state = match (true) {
            $state['phase'] === 'draw' && $type === 'draw' => $this->draw($state, $rng, $events),
            $state['phase'] === 'draw' && $type === 'takePile' => $this->takePile($state, $events),
            $state['phase'] === 'play' && $type === 'meld' => $this->meld($state, $move, $rng, $events),
            $state['phase'] === 'play' && $type === 'add' => $this->add($state, $move, $rng, $events),
            $state['phase'] === 'play' && $type === 'swap' => $this->swap($state, $move, $events),
            $state['phase'] === 'play' && $type === 'discard' => $this->discard($state, $move, $rng, $events),
            default => throw new InvalidMove('Deze zet kan nu niet.'),
        };

        return new GameStep($this->discardLast($state, $rng, $events), $events);
    }

    /**
     * Houdt de speler na een zet een kaart over en kan die alleen nog weg, dan gaat dat vanzelf. Kan hij er
     * nog een joker mee ruilen, of hem aanleggen om uit te gaan, dan kiest de speler zelf.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function discardLast(array $state, Rng $rng, array &$events): array
    {
        $hand = $state['hands'][$state['turn']];
        if ($state['phase'] !== 'play' || count($hand) !== 1) {
            return $state;
        }
        foreach ($state['opened'][$state['turn']] ? $state['melds'] : [] as $meld) {
            if (($state['settings']['swap'] === 'on' && JokerMelds::swap($meld, $hand[0]) !== null)
                || ($state['settings']['goOut'] === 'free' && JokerMelds::add($meld, $hand) !== null)) {
                return $state;
            }
        }

        return $this->discard($state, ['card' => $hand[0]], $rng, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function draw(array $state, Rng $rng, array &$events): array
    {
        if ($state['stock'] === []) {
            if ($state['turns'] >= self::MAX_TURNS * count($state['players'])) {
                return $this->endRound($state, null, $rng, $events);
            }
            // De stapel wordt geschud als nieuwe stok; de bovenste kaart blijft liggen.
            $top = array_pop($state['pile']);
            $state['stock'] = $rng->shuffle($state['pile']);
            $state['pile'] = [$top];
            $events[] = ['type' => 'reshuffled', 'count' => count($state['stock'])];
        }
        $card = array_pop($state['stock']);
        $events[] = ['type' => 'drew', 'seat' => $state['players'][$state['turn']]];

        return $this->receive($state, $card, null);
    }

    /** Mag wie aan de beurt is de bovenste kaart van de stapel pakken? */
    public static function mayTakePile(array $state): bool
    {
        return $state['pile'] !== [] && ($state['settings']['pile'] === 'free' || $state['opened'][$state['turn']]);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function takePile(array $state, array &$events): array
    {
        if (!self::mayTakePile($state)) {
            throw new InvalidMove('Je mag pas van de aflegstapel pakken als je op tafel ligt.');
        }
        $card = array_pop($state['pile']);
        $events[] = ['type' => 'tookPile', 'seat' => $state['players'][$state['turn']], 'card' => $card];

        return $this->receive($state, $card, $card);
    }

    /** @return array<string, mixed> */
    private function receive(array $state, string $card, ?string $taken): array
    {
        $player = $state['turn'];
        $state['hands'][$player] = JokerMelds::sort([...$state['hands'][$player], $card]);

        return [...$state, 'phase' => 'play', 'taken' => $taken, 'openedNow' => false];
    }

    /** @return list<string> */
    private function cardList(mixed $cards): array
    {
        if (!is_array($cards) || $cards === [] || !array_is_list($cards) || array_filter($cards, static fn (mixed $card): bool => !is_string($card) || strlen($card) !== 2) !== []) {
            throw new InvalidMove('Kies kaarten.');
        }

        return $cards;
    }

    /**
     * Wat er deze ronde nodig is om op tafel te komen. Bij `contract` verschilt dat per ronde.
     *
     * @param array<string, mixed> $state
     */
    public static function requirement(array $state): string
    {
        $opening = $state['settings']['opening'];

        return $opening === 'contract' ? ['free', 'any40', 'run4', 'run5', 'all'][($state['round'] - 1) % 5] : $opening;
    }

    /**
     * Zijn deze combinaties samen genoeg om op tafel te komen?
     *
     * @param list<array{type: string, cards: list<string>, suit?: string, start?: int}> $melds
     * @param int $left kaarten die je overhoudt
     */
    public static function meets(string $requirement, array $melds, int $left): bool
    {
        $total = 0;
        $suits = [];
        $longest = 0;
        foreach ($melds as $meld) {
            $points = JokerMelds::points($meld);
            $total += $points;
            if ($meld['type'] === 'run') {
                $suits[$meld['suit']] = ($suits[$meld['suit']] ?? 0) + $points;
                $longest = max($longest, count($meld['cards']));
            }
        }

        return $melds !== [] && match ($requirement) {
            'suit40' => $suits !== [] && max($suits) >= 40,
            'any40' => $total >= 40,
            'any30' => $total >= 30,
            'run4' => $longest >= 4,
            'run5' => $longest >= 5,
            'all' => $left <= 1,
            default => true,
        };
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function meld(array $state, array $move, Rng $rng, array &$events): array
    {
        $player = $state['turn'];
        $groups = $move['groups'] ?? null;
        if (!is_array($groups) || $groups === [] || !array_is_list($groups)) {
            throw new InvalidMove('Kies combinaties.');
        }
        $groups = array_map($this->cardList(...), $groups);
        $hand = JokerMelds::without($state['hands'][$player], array_merge(...$groups))
            ?? throw new InvalidMove('Die kaarten heb je niet.');
        $melds = [];
        foreach ($groups as $cards) {
            $melds[] = JokerMelds::make($cards)
                ?? throw new InvalidMove('Dit is geen setje of straatje.');
        }
        $this->checkCardsLeft($state, count($hand));
        if (!$state['opened'][$player]) {
            $requirement = self::requirement($state);
            if (!self::meets($requirement, $melds, count($hand))) {
                throw new InvalidMove(match ($requirement) {
                    'suit40' => 'Om op tafel te komen heb je minstens 40 punten aan straatjes van een kleur nodig.',
                    'any40' => 'Je eerste combinaties moeten samen minstens 40 punten zijn.',
                    'any30' => 'Je eerste combinaties moeten samen minstens 30 punten zijn.',
                    'run4' => 'Deze ronde heb je een straatje van minstens vier kaarten nodig.',
                    'run5' => 'Deze ronde heb je een straatje van minstens vijf kaarten nodig.',
                    default => 'Deze ronde moet je al je kaarten in een keer kwijt kunnen.',
                });
            }
            $state['opened'][$player] = true;
            $state['openedNow'] = true;
        }
        $id = count($state['melds']);
        $owner = $state['players'][$player];
        $laid = array_map(static fn (array $meld, int $index): array => ['id' => $id + $index, 'seat' => $owner, ...$meld], $melds, array_keys($melds));
        $state['melds'] = [...$state['melds'], ...$laid];
        $events[] = ['type' => 'melded', 'seat' => $owner, 'melds' => $laid];

        return $this->afterLaying($state, $hand, $rng, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @return array{int, array<string, mixed>} de plek en de combinatie
     */
    private function target(array $state, array $move): array
    {
        if (!$state['opened'][$state['turn']]) {
            throw new InvalidMove('Je ligt nog niet op tafel.');
        }
        $id = $move['meld'] ?? null;

        return is_int($id) && isset($state['melds'][$id]) ? [$id, $state['melds'][$id]] : throw new InvalidMove('Kies een combinatie.');
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function add(array $state, array $move, Rng $rng, array &$events): array
    {
        [$id, $meld] = $this->target($state, $move);
        $player = $state['turn'];
        $cards = $this->cardList($move['cards'] ?? null);
        $hand = JokerMelds::without($state['hands'][$player], $cards) ?? throw new InvalidMove('Die kaarten heb je niet.');
        $after = JokerMelds::add($meld, $cards) ?? throw new InvalidMove('Die kaarten passen daar niet.');
        $this->checkCardsLeft($state, count($hand));
        $state['melds'][$id] = [...$meld, ...$after];
        $events[] = ['type' => 'added', 'seat' => $state['players'][$player], 'cards' => $cards, 'meld' => $state['melds'][$id]];

        return $this->afterLaying($state, $hand, $rng, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function swap(array $state, array $move, array &$events): array
    {
        if ($state['settings']['swap'] !== 'on') {
            throw new InvalidMove('Jokers ruilen staat uit.');
        }
        [$id, $meld] = $this->target($state, $move);
        $player = $state['turn'];
        $card = $move['card'] ?? null;
        $hand = is_string($card) ? JokerMelds::without($state['hands'][$player], [$card]) : null;
        if ($hand === null) {
            throw new InvalidMove('Die kaart heb je niet.');
        }
        $after = JokerMelds::swap($meld, $card) ?? throw new InvalidMove('Voor die kaart ligt hier geen joker.');
        $state['melds'][$id] = [...$meld, ...$after];
        $state['hands'][$player] = JokerMelds::sort([...$hand, JokerMelds::JOKER]);
        $events[] = ['type' => 'swapped', 'seat' => $state['players'][$player], 'card' => $card, 'meld' => $state['melds'][$id]];

        return $state;
    }

    /** Uitgaan gaat met je laatste kaart op de stapel, tenzij je ook alles mag neerleggen. */
    private function checkCardsLeft(array $state, int $left): void
    {
        if ($left < 1 && $state['settings']['goOut'] === 'discard') {
            throw new InvalidMove('Houd een kaart over om weg te gooien.');
        }
    }

    /**
     * @param array<string, mixed> $state
     * @param list<string> $hand
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function afterLaying(array $state, array $hand, Rng $rng, array &$events): array
    {
        $state['hands'][$state['turn']] = $hand;

        return $hand === [] ? $this->endRound($state, $state['turn'], $rng, $events) : $state;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function discard(array $state, array $move, Rng $rng, array &$events): array
    {
        $player = $state['turn'];
        $card = $move['card'] ?? null;
        $hand = is_string($card) ? JokerMelds::without($state['hands'][$player], [$card]) : null;
        if ($hand === null) {
            throw new InvalidMove('Die kaart heb je niet.');
        }
        if (self::isLocked($state, $card)) {
            throw new InvalidMove('De kaart die je net van de stapel pakte mag je niet meteen weer weggooien.');
        }
        $state['hands'][$player] = $hand;
        $state['pile'][] = $card;
        $events[] = ['type' => 'discarded', 'seat' => $state['players'][$player], 'card' => $card];
        if ($hand === []) {
            return $this->endRound($state, $player, $rng, $events);
        }

        return [...$state, 'phase' => 'draw', 'turn' => ($player + 1) % count($state['players']), 'turns' => $state['turns'] + 1, 'taken' => null, 'openedNow' => false];
    }

    /** De kaart die je net van de stapel pakte gaat niet meteen terug, behalve als je er nog een hebt of ermee uitgaat. */
    public static function isLocked(array $state, string $card): bool
    {
        $hand = $state['hands'][$state['turn']];

        return $state['taken'] === $card && count($hand) > 1 && count(array_keys($hand, $card, true)) === 1;
    }

    /**
     * @param list<string> $hand
     */
    private function penalty(array $hand, string $setting): int
    {
        if ($setting === 'cards') {
            return count($hand);
        }
        $joker = $setting === 'points50' ? 50 : 25;

        return array_sum(array_map(static fn (string $card): int => $card === JokerMelds::JOKER ? $joker : JokerMelds::handValue($card), $hand));
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function endRound(array $state, ?int $out, Rng $rng, array &$events): array
    {
        $settings = $state['settings'];
        // In een beurt op tafel gekomen en uitgegaan: dubbele straf voor de rest.
        $double = $out !== null && $settings['double'] === 'on' && $state['openedNow'];
        $scores = [];
        foreach ($state['players'] as $player => $seat) {
            $points = $player === $out ? 0 : $this->penalty($state['hands'][$player], $settings['penalty']) * ($double ? 2 : 1);
            $state['totals'][$player] += $points;
            $scores[] = ['seat' => $seat, 'round' => $points, 'total' => $state['totals'][$player], 'cards' => $state['hands'][$player]];
        }
        $events[] = ['type' => 'roundEnded', 'round' => $state['round'], 'out' => $out === null ? null : $state['players'][$out], 'double' => $double, 'scores' => $scores];
        $over = match ($settings['end']) {
            'rounds5' => $state['round'] >= 5,
            'rounds10' => $state['round'] >= 10,
            'points250' => max($state['totals']) >= 250,
            default => max($state['totals']) >= 500,
        };

        return $over
            ? [...$state, 'phase' => 'over']
            : $this->newRound($state, ($state['starter'] + 1) % count($state['players']), $rng, $events);
    }

    public function outcome(array $state): ?array
    {
        if ($state['phase'] !== 'over') {
            return null;
        }
        $best = min($state['totals']);

        return ['winners' => array_values(array_filter(
            $state['players'],
            static fn (int $player): bool => $state['totals'][$player] === $best,
            ARRAY_FILTER_USE_KEY
        ))];
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, $state['players'], true);
        $mine = $state['phase'] !== 'over' && $me === $state['turn'];

        return [
            'round' => $state['round'],
            'phase' => $state['phase'],
            'settings' => $state['settings'],
            'requirement' => self::requirement($state),
            'turnSeat' => $state['phase'] === 'over' ? null : $state['players'][$state['turn']],
            'stock' => count($state['stock']),
            'pile' => ['top' => $state['pile'] === [] ? null : $state['pile'][count($state['pile']) - 1], 'count' => count($state['pile'])],
            'players' => array_map(static fn (int $seat, array $hand, bool $opened, int $total): array => [
                'seat' => $seat, 'cards' => count($hand), 'opened' => $opened, 'total' => $total,
            ], $state['players'], $state['hands'], $state['opened'], $state['totals']),
            'melds' => $state['melds'],
            'hand' => $me === false ? [] : $state['hands'][$me],
            'mayTake' => $mine && $state['phase'] === 'draw' && self::mayTakePile($state),
            'taken' => $mine ? $state['taken'] : null,
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        return (new JokerBot())->move($state, $level, $rng);
    }
}
