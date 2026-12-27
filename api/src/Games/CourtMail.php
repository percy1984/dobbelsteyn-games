<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Hofpost (Love Letters) voor twee tot zes spelers, zie docs/hofpost.md.
 *
 * Spelers staan in de staat op volgorde (0, 1, 2, ...); `players` vertaalt die naar plaatsnummers. Een kaart
 * is de naam van de rol. De trekstapel begint bij index 0; het einde van de lijst is de onderkant.
 *
 * Staat: ['players' => list<int>, 'settings' => array, 'round' => int, 'phase' => 'play'|'keep'|'over',
 *         'turn' => int, 'deck' => list<string>, 'aside' => null|string, 'open' => list<string>,
 *         'hands' => list<list<string>>, 'discards' => list<list<string>>, 'out' => list<bool>,
 *         'safe' => list<bool>, 'known' => list<list<null|string>> (known[kijker][ander]),
 *         'tokens' => list<int>, 'winners' => list<int>]
 */
final class CourtMail implements EventedGame, PlayerLimits
{
    /** Per uitgave de rol => [waarde, aantal]. */
    public const CARDS = [
        '16-cards' => [
            'guard' => [1, 5], 'priest' => [2, 2], 'baron' => [3, 2], 'handmaid' => [4, 2], 'prince' => [5, 2],
            'king' => [6, 1], 'countess' => [7, 1], 'princess' => [8, 1],
        ],
        '21-cards' => [
            'spy' => [0, 2], 'guard' => [1, 6], 'priest' => [2, 2], 'baron' => [3, 2], 'handmaid' => [4, 2],
            'prince' => [5, 2], 'chancellor' => [6, 2], 'king' => [7, 1], 'countess' => [8, 1], 'princess' => [9, 1],
        ],
    ];

    /** Zegels om te winnen, per uitgave en aantal spelers. */
    private const TOKENS = [
        '16-cards' => [2 => 7, 3 => 5, 4 => 4],
        '21-cards' => [2 => 6, 3 => 5, 4 => 4, 5 => 3, 6 => 3],
    ];

    /** Rollen die een andere speler als doel hebben. */
    private const TARGETED = ['guard', 'priest', 'baron', 'prince', 'king'];

    private readonly CourtMailBot $bot;

    /** @param float $botBudgetMs hoelang een bot over een zet mag nadenken; er spelen er meer na elkaar */
    public function __construct(float $botBudgetMs = 150)
    {
        $this->bot = new CourtMailBot($botBudgetMs);
    }

    public function slug(): string
    {
        return 'hofpost';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 6;
    }

    public function maxPlayersFor(array $settings): int
    {
        return max(array_keys(self::TOKENS[$settings['edition']]));
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'edition', 'type' => 'choice', 'default' => '16-cards', 'choices' => ['16-cards', '21-cards']],
            ['key' => 'tokens', 'type' => 'choice', 'default' => 'standard', 'choices' => ['standard', 'short']],
        ];
    }

    public function normalizeSettings(array $settings): array
    {
        $normalized = [];
        foreach ($this->settingsSchema() as $field) {
            $value = $settings[$field['key']] ?? $field['default'];
            if (!in_array($value, $field['choices'], true)) {
                throw new InvalidArgumentException("Ongeldige waarde voor {$field['key']}.");
            }
            $normalized[$field['key']] = $value;
        }

        return $normalized;
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $settings = $this->normalizeSettings($settings);
        $count = count($seatNos);
        if ($count < $this->minPlayers() || $count > $this->maxPlayersFor($settings)) {
            throw new InvalidArgumentException("Hofpost met deze kaarten is voor 2 tot {$this->maxPlayersFor($settings)} spelers.");
        }

        return self::deal([
            'players' => array_values($seatNos),
            'settings' => $settings,
            'round' => 0,
            'tokens' => array_fill(0, $count, 0),
            'winners' => [],
        ], $rng->int(0, $count - 1), $rng);
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, $state['players'], true);
        $players = [];
        foreach ($state['players'] as $i => $seat) {
            $players[] = [
                'seat' => $seat,
                'tokens' => $state['tokens'][$i],
                'cards' => count($state['hands'][$i]),
                'out' => $state['out'][$i],
                'safe' => $state['safe'][$i],
                'discards' => $state['discards'][$i],
                // Alleen wat jij van deze speler gezien hebt en nog zeker klopt.
                'known' => $me === false || $state['out'][$i] ? null : $state['known'][$me][$i],
            ];
        }

        return [
            'round' => $state['round'],
            'phase' => $state['phase'],
            'settings' => $state['settings'],
            'goal' => self::goal($state),
            'deck' => count($state['deck']),
            'open' => $state['open'],
            'turnSeat' => $state['phase'] === 'over' ? null : $state['players'][$state['turn']],
            'players' => $players,
            'hand' => $me === false ? [] : $state['hands'][$me],
            'moves' => $me === $state['turn'] && $state['phase'] === 'play' ? self::options($state) : [],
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
        if ($state['phase'] === 'over') {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }

        $internal = $state['phase'] === 'keep' ? self::checkKeep($state, $move) : self::checkPlay($state, $move);
        [$state, $events] = self::step($state, $internal);
        if (!self::roundIsOver($state)) {
            return new GameStep(self::nextTurn($state), $events);
        }

        return self::endRound($state, $events, $rng);
    }

    public function outcome(array $state): ?array
    {
        return $state['phase'] === 'over' ? ['winners' => array_map(static fn (int $i): int => $state['players'][$i], $state['winners'])] : null;
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }
        $move = $this->bot->move($state, $level, $rng);
        if (isset($move['target'])) {
            $move['target'] = $state['players'][$move['target']];
        }

        return array_filter($move, static fn (mixed $value): bool => $value !== null);
    }

    public static function value(array $state, string $card): int
    {
        return self::CARDS[$state['settings']['edition']][$card][0];
    }

    /**
     * Wat de speler aan de beurt mag spelen: per kaart de mogelijke doelen als plaatsnummers (leeg: geen doel nodig
     * of niemand beschikbaar).
     *
     * @param array<string, mixed> $state
     * @return list<array{card: string, targets: list<int>}>
     */
    private static function options(array $state): array
    {
        return array_map(static fn (string $card): array => [
            'card' => $card,
            'targets' => array_map(static fn (int $i): int => $state['players'][$i], self::targets($state, $card)),
        ], self::playable($state));
    }

    /**
     * @param array<string, mixed> $state
     * @return list<string>
     */
    public static function playable(array $state): array
    {
        $hand = array_values(array_unique($state['hands'][$state['turn']]));
        if (in_array('countess', $hand, true) && array_intersect(['king', 'prince'], $hand) !== []) {
            return ['countess'];
        }

        return $hand;
    }

    /**
     * @param array<string, mixed> $state
     * @return list<int> spelers op volgorde in de staat
     */
    public static function targets(array $state, string $card): array
    {
        if (!in_array($card, self::TARGETED, true)) {
            return [];
        }
        $targets = [];
        foreach ($state['players'] as $i => $_) {
            if ($card === 'prince' && $i === $state['turn'] || $i !== $state['turn'] && !$state['out'][$i] && !$state['safe'][$i]) {
                $targets[] = $i;
            }
        }

        return $targets;
    }

    /**
     * Voert een geldige zet uit, zonder daarna de beurt door te geven (ook voor de bot).
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move doelen zijn hier spelers op volgorde, geen plaatsnummers
     * @return array{array<string, mixed>, list<array<string, mixed>>}
     */
    public static function step(array $state, array $move): array
    {
        $me = $state['turn'];
        if ($move['type'] === 'keep') {
            $state['hands'][$me] = [$move['card']];
            $state['deck'] = [...$state['deck'], ...$move['bottom']];
            $state['phase'] = 'play';

            return [self::forget($state, $me), [['type' => 'kept', 'seat' => $state['players'][$me], 'returned' => count($move['bottom'])]]];
        }

        $card = $move['card'];
        $target = $move['target'] ?? null;
        $guess = $move['guess'] ?? null;
        $state['hands'][$me] = self::without($state['hands'][$me], $card);
        $state['discards'][$me][] = $card;
        foreach ($state['known'] as $viewer => $seen) {
            if ($seen[$me] === $card) {
                $state['known'][$viewer][$me] = null;
            }
        }
        $played = [
            'type' => 'played',
            'seat' => $state['players'][$me],
            'card' => $card,
            'target' => $target === null ? null : $state['players'][$target],
            'guess' => $guess,
            'result' => null,
        ];
        $events = [];

        if ($card === 'princess') {
            $state = self::eliminate($state, $me, $events);
        } elseif ($card === 'handmaid') {
            $state['safe'][$me] = true;
        } elseif ($card === 'chancellor') {
            $drawn = array_splice($state['deck'], 0, 2);
            if ($drawn !== []) {
                $state['hands'][$me] = [...$state['hands'][$me], ...$drawn];
                $state['phase'] = 'keep';
            }
        } elseif ($target !== null) {
            $mine = $state['hands'][$me][0];
            $theirs = $state['hands'][$target][0];
            if ($card === 'guard') {
                $played['result'] = $theirs === $guess ? 'hit' : 'miss';
                if ($theirs === $guess) {
                    $state = self::eliminate($state, $target, $events);
                }
            } elseif ($card === 'priest') {
                $state['known'][$me][$target] = $theirs;
            } elseif ($card === 'baron') {
                $difference = self::value($state, $mine) <=> self::value($state, $theirs);
                $played['result'] = ['lost', 'tie', 'won'][$difference + 1];
                if ($difference === 0) {
                    $state['known'][$me][$target] = $theirs;
                    $state['known'][$target][$me] = $mine;
                } else {
                    $state = self::eliminate($state, $difference > 0 ? $target : $me, $events);
                }
            } elseif ($card === 'king') {
                $state['hands'][$me] = [$theirs];
                $state['hands'][$target] = [$mine];
                foreach ($state['known'] as $viewer => $seen) {
                    [$state['known'][$viewer][$me], $state['known'][$viewer][$target]] = [$seen[$target], $seen[$me]];
                }
                $state['known'][$me][$target] = $mine;
                $state['known'][$target][$me] = $theirs;
                $state['known'][$me][$me] = $state['known'][$target][$target] = null;
            } elseif ($theirs === 'princess') {
                $state = self::eliminate($state, $target, $events);
            } else {
                $state['discards'][$target][] = $theirs;
                $events[] = ['type' => 'discarded', 'seat' => $state['players'][$target], 'card' => $theirs];
                if ($state['deck'] === []) {
                    // De stapel is leeg: dan de kaart die aan het begin opzij ging.
                    $state['hands'][$target] = [$state['aside']];
                    $state['aside'] = null;
                } else {
                    $state['hands'][$target] = [array_shift($state['deck'])];
                }
                $state = self::forget($state, $target);
            }
        }

        return [$state, [$played, ...$events]];
    }

    /**
     * De volgende speler trekt een kaart, of de kanselier kiest nog.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public static function nextTurn(array $state): array
    {
        if ($state['phase'] === 'keep') {
            return $state;
        }
        do {
            $state['turn'] = ($state['turn'] + 1) % count($state['players']);
        } while ($state['out'][$state['turn']]);

        return self::draw($state);
    }

    /** @param array<string, mixed> $state */
    public static function roundIsOver(array $state): bool
    {
        return $state['phase'] !== 'keep' && ($state['deck'] === [] || count(self::alive($state)) === 1);
    }

    /**
     * Wie deze ronde een zegel krijgt.
     *
     * @param array<string, mixed> $state
     * @return non-empty-list<int>
     */
    public static function roundWinners(array $state): array
    {
        $values = [];
        foreach (self::alive($state) as $i) {
            $values[$i] = self::value($state, $state['hands'][$i][0]);
        }

        return array_keys($values, max($values), true);
    }

    /**
     * De enige overlevende die een spion speelde of aflegde.
     *
     * @param array<string, mixed> $state
     */
    public static function spyBonus(array $state): ?int
    {
        $spies = array_values(array_filter(self::alive($state), static fn (int $i): bool => in_array('spy', $state['discards'][$i], true)));

        return count($spies) === 1 ? $spies[0] : null;
    }

    /**
     * @param array<string, mixed> $state
     * @return list<int>
     */
    public static function alive(array $state): array
    {
        return array_keys($state['out'], false, true);
    }

    /**
     * @param list<string> $cards
     * @return list<string>
     */
    public static function without(array $cards, string $card): array
    {
        unset($cards[array_search($card, $cards, true)]);

        return array_values($cards);
    }

    /** @return list<string> */
    public static function fullDeck(string $edition): array
    {
        $deck = [];
        foreach (self::CARDS[$edition] as $card => [, $count]) {
            array_push($deck, ...array_fill(0, $count, $card));
        }

        return $deck;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @return array<string, mixed>
     */
    private static function checkPlay(array $state, array $move): array
    {
        $card = $move['card'] ?? null;
        if (($move['type'] ?? null) !== 'play' || !is_string($card) || !in_array($card, $state['hands'][$state['turn']], true)) {
            throw new InvalidMove('Kies een kaart uit je hand.');
        }
        if (!in_array($card, self::playable($state), true)) {
            throw new InvalidMove('Je moet de gravin spelen.');
        }

        $targets = self::targets($state, $card);
        $target = array_search($move['target'] ?? null, $state['players'], true);
        if ($targets === []) {
            return ['type' => 'play', 'card' => $card];
        }
        if ($target === false || !in_array($target, $targets, true)) {
            throw new InvalidMove('Kies een speler die niet beschermd is.');
        }
        if ($card !== 'guard') {
            return ['type' => 'play', 'card' => $card, 'target' => $target];
        }
        $guess = $move['guess'] ?? null;
        if (!is_string($guess) || $guess === 'guard' || !isset(self::CARDS[$state['settings']['edition']][$guess])) {
            throw new InvalidMove('Noem een kaart, maar niet de wachter.');
        }

        return ['type' => 'play', 'card' => $card, 'target' => $target, 'guess' => $guess];
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @return array<string, mixed>
     */
    private static function checkKeep(array $state, array $move): array
    {
        $hand = $state['hands'][$state['turn']];
        $card = $move['card'] ?? null;
        $bottom = $move['bottom'] ?? null;
        if (($move['type'] ?? null) !== 'keep' || !is_string($card) || !in_array($card, $hand, true) || !is_array($bottom) || !array_is_list($bottom)) {
            throw new InvalidMove('Kies welke kaart je houdt.');
        }
        $rest = self::without($hand, $card);
        $given = $bottom;
        sort($rest);
        sort($given);
        if ($rest !== $given) {
            throw new InvalidMove('Leg de andere kaarten onder de stapel.');
        }

        return ['type' => 'keep', 'card' => $card, 'bottom' => $bottom];
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private static function eliminate(array $state, int $player, array &$events): array
    {
        $card = $state['hands'][$player][0] ?? null;
        $state['out'][$player] = true;
        $state['safe'][$player] = false;
        $state['hands'][$player] = [];
        if ($card !== null) {
            $state['discards'][$player][] = $card;
        }
        $events[] = ['type' => 'out', 'seat' => $state['players'][$player], 'card' => $card];

        return self::forget($state, $player);
    }

    /**
     * Niemand weet nog welke kaart deze speler heeft.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private static function forget(array $state, int $player): array
    {
        foreach (array_keys($state['known']) as $viewer) {
            $state['known'][$viewer][$player] = null;
        }

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private static function draw(array $state): array
    {
        $state['safe'][$state['turn']] = false;
        $state['hands'][$state['turn']][] = array_shift($state['deck']);

        return $state;
    }

    /** @param array<string, mixed> $state */
    private static function goal(array $state): int
    {
        return self::TOKENS[$state['settings']['edition']][count($state['players'])] - ($state['settings']['tokens'] === 'short' ? 2 : 0);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private static function endRound(array $state, array $events, Rng $rng): GameStep
    {
        $alive = self::alive($state);
        $winners = self::roundWinners($state);
        $spy = self::spyBonus($state);
        $before = $state['tokens'];
        foreach ([...$winners, ...($spy === null ? [] : [$spy])] as $i) {
            $state['tokens'][$i]++;
        }
        $seats = $state['players'];
        $events[] = [
            'type' => 'roundEnded',
            'round' => $state['round'],
            'winners' => array_map(static fn (int $i): int => $seats[$i], $winners),
            'spy' => $spy === null ? null : $seats[$spy],
            // Alleen als er vergeleken is, gaan de kaarten open.
            'hands' => count($alive) === 1 ? [] : array_map(static fn (int $i): array => ['seat' => $seats[$i], 'card' => $state['hands'][$i][0]], $alive),
            'scores' => array_map(static fn (int $seat, int $old, int $new): array => ['seat' => $seat, 'round' => $new - $old, 'total' => $new], $seats, $before, $state['tokens']),
        ];

        if (max($state['tokens']) >= self::goal($state)) {
            $state['phase'] = 'over';
            $state['winners'] = array_keys($state['tokens'], max($state['tokens']), true);

            return new GameStep($state, $events);
        }
        $next = self::deal($state, $rng->pick($winners), $rng);

        return new GameStep($next->state, [...$events, ...$next->events]);
    }

    /** @param array<string, mixed> $state */
    private static function deal(array $state, int $starter, Rng $rng): GameStep
    {
        $count = count($state['players']);
        $deck = $rng->shuffle(self::fullDeck($state['settings']['edition']));
        $aside = array_shift($deck);
        $open = $count === 2 ? array_splice($deck, 0, 3) : [];
        $hands = array_map(static fn (string $card): array => [$card], array_splice($deck, 0, $count));
        $state = self::draw([
            ...$state,
            'round' => $state['round'] + 1,
            'phase' => 'play',
            'turn' => $starter,
            'deck' => $deck,
            'aside' => $aside,
            'open' => $open,
            'hands' => $hands,
            'discards' => array_fill(0, $count, []),
            'out' => array_fill(0, $count, false),
            'safe' => array_fill(0, $count, false),
            'known' => array_fill(0, $count, array_fill(0, $count, null)),
        ]);

        return new GameStep($state, [['type' => 'dealt', 'round' => $state['round'], 'starter' => $state['players'][$starter]]]);
    }
}
