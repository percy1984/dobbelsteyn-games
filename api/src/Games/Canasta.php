<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Canasta met huisregels, in drie varianten met dezelfde regels: `1v1`, `1v1v1` en `2v2`. Zie
 * `docs/canasta.md`.
 *
 * Staat:
 *  - `players` plaatsnummers, `side` de partij per speler (bij 2v2 zitten partners tegenover elkaar)
 *  - `totals` per partij, van de vorige rondes
 *  - `hands` per speler, `stock` (dicht) en `pile` (aflegstapel, bovenste achteraan)
 *  - `melds` per partij: rang naar kaarten; `redThrees` en `redPoints` per partij in deze ronde
 *  - `phase`: `draw` (kaarten pakken), `play`, `answer` (de partner antwoordt) of `over`
 *  - `redPlayed`: aantal rode drieën dat deze beurt gespeeld is; is dat er een, dan legt de speler niets meer weg
 *  - `answer`: wat de partner antwoordde
 *  - `last`: de kaarten zijn op (de stapel wordt maar een keer geschud), dus na deze beurt is de ronde klaar
 *  - `shuffled`: de stapel is deze ronde geschud; drieën zijn nu gewone kaarten en de stapel is niet meer te pakken
 *  - `taken` per speler: kaarten die iedereen van de stapel in die hand zag gaan (voor de bots)
 */
final class Canasta implements EventedGame
{
    private const CARDS = 13;
    private const DRAW = 2;
    private const RED_THREE = 100;
    private const FOURTH_RED_THREE = 500;
    private const GOING_OUT = 100;

    /** @var array<string, int> variant naar aantal spelers */
    private const VARIANTS = ['1v1' => 2, '1v1v1' => 3, '2v2' => 4];

    public function __construct(private readonly string $variant)
    {
        if (!isset(self::VARIANTS[$variant])) {
            throw new InvalidArgumentException("Onbekende variant {$variant}.");
        }
    }

    public function slug(): string
    {
        return 'canasta-' . $this->variant;
    }

    public function minPlayers(): int
    {
        return self::VARIANTS[$this->variant];
    }

    public function maxPlayers(): int
    {
        return self::VARIANTS[$this->variant];
    }

    public function settingsSchema(): array
    {
        $schema = [['key' => 'target', 'type' => 'choice', 'default' => '5000', 'choices' => ['4000', '5000']]];
        if ($this->variant === '2v2') {
            $schema[] = ['key' => 'askPartner', 'type' => 'choice', 'default' => 'off', 'choices' => ['on', 'off']];
        }

        return $schema;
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
        $count = count($seatNos);
        if ($count !== self::VARIANTS[$this->variant]) {
            throw new InvalidArgumentException("Canasta {$this->variant} is voor {$this->minPlayers()} spelers.");
        }
        $side = array_map(fn (int $i): int => $this->variant === '2v2' ? $i % 2 : $i, range(0, $count - 1));
        $state = [
            'variant' => $this->variant,
            'settings' => $this->normalizeSettings($settings),
            'players' => array_values($seatNos),
            'side' => $side,
            'totals' => array_fill(0, max($side) + 1, 0),
            'round' => 0,
        ];
        $events = [];

        return new GameStep($this->newRound($state, $rng->int(0, $count - 1), $rng, $events), $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function newRound(array $state, int $starter, Rng $rng, array &$events): array
    {
        $players = count($state['players']);
        $sides = count($state['totals']);
        $stock = $rng->shuffle(CanastaRules::deck());
        $hands = [];
        for ($i = 0; $i < $players; $i++) {
            $hands[] = CanastaRules::sort(array_splice($stock, 0, self::CARDS));
        }
        // Op een drie of een wilde kaart komt nog een kaart.
        $pile = [];
        do {
            $card = array_pop($stock);
            $pile[] = $card;
        } while (CanastaRules::isWild($card) || $card[1] === '3');

        $state = [
            ...$state,
            'round' => $state['round'] + 1,
            'starter' => $starter,
            'turn' => $starter,
            'phase' => 'draw',
            'hands' => $hands,
            'stock' => $stock,
            'pile' => $pile,
            'melds' => array_fill(0, $sides, []),
            'redThrees' => array_fill(0, $sides, 0),
            'redPoints' => array_fill(0, $sides, 0),
            'taken' => array_fill(0, $players, []),
            'redPlayed' => 0,
            'answer' => null,
            'last' => false,
            'shuffled' => false,
        ];
        $events[] = ['type' => 'dealt', 'round' => $state['round'], 'starter' => $state['players'][$starter], 'pile' => $pile];

        return $state;
    }

    public function activeSeats(array $state): array
    {
        return match ($state['phase']) {
            'over' => [],
            'answer' => [$state['players'][$this->partner($state)]],
            default => [$state['players'][$state['turn']]],
        };
    }

    /** @param array<string, mixed> $state */
    private function partner(array $state): int
    {
        return ($state['turn'] + 2) % count($state['players']);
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
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        $events = [];
        $type = $move['type'] ?? null;
        $state = match (true) {
            $state['phase'] === 'answer' && $type === 'answerOut' => $this->answerOut($state, $move, $events),
            $state['phase'] === 'draw' && $type === 'draw' => $this->draw($state, $rng, $events),
            $state['phase'] === 'draw' && $type === 'takePile' => $this->takePile($state, $move, $rng, $events),
            $state['phase'] === 'play' && $type === 'meld' => $this->meld($state, $move, $events),
            $state['phase'] === 'play' && $type === 'playRedThree' => $this->playRedThree($state, $move, $rng, $events),
            $state['phase'] === 'play' && $type === 'discard' => $this->discard($state, $move, $rng, $events),
            $state['phase'] === 'play' && $type === 'endTurn' => $this->endTurn($state, $rng, $events),
            $state['phase'] === 'play' && $type === 'askOut' => $this->askOut($state, $events),
            default => throw new InvalidMove('Deze zet kan nu niet.'),
        };

        return new GameStep($this->discardLast($state, $rng, $events), $events);
    }

    /**
     * Houdt de speler na een zet een kaart over, dan is weggooien en uitgaan het enige wat nog kan. Dat gaat
     * dan vanzelf. Een rode drie niet: die levert twee nieuwe kaarten op.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function discardLast(array $state, Rng $rng, array &$events): array
    {
        $hand = $state['hands'][$state['turn']];
        if ($state['phase'] !== 'play' || count($hand) !== 1 || $state['redPlayed'] > 0 || $state['answer'] === false
            || (CanastaRules::isRedThree($hand[0]) && !self::isShuffled($state))
            || !self::hasCanasta($state['melds'][$state['side'][$state['turn']]])) {
            return $state;
        }

        return $this->discard($state, ['card' => $hand[0]], $rng, $events);
    }

    /**
     * Pakt kaarten van de stok. Is die leeg, dan wordt de aflegstapel geschud, ook wat onder een rode
     * drie lag. `$keep` kaarten bovenop de stapel blijven liggen.
     *
     * Dat gebeurt een keer per ronde. Vanaf dan zijn drieën gewone kaarten en is de stapel niet meer te
     * pakken. Is de stok daarna weer leeg, dan is dit de laatste beurt van de ronde.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array{array<string, mixed>, int} de staat en hoeveel kaarten er echt gepakt zijn
     */
    private function drawCards(array $state, int $count, int $keep, Rng $rng, array &$events): array
    {
        $player = $state['turn'];
        $drawn = [];
        while (count($drawn) < $count) {
            if ($state['stock'] === []) {
                $rest = array_slice($state['pile'], 0, count($state['pile']) - $keep);
                if ($rest === [] || self::isShuffled($state)) {
                    break;
                }
                $state['shuffled'] = true;
                $state['stock'] = $rng->shuffle($rest);
                $state['pile'] = array_slice($state['pile'], count($rest));
                $events[] = ['type' => 'reshuffled', 'count' => count($rest)];
            }
            $drawn[] = array_pop($state['stock']);
        }
        $state['hands'][$player] = CanastaRules::sort([...$state['hands'][$player], ...$drawn]);
        $state['last'] = $state['last'] || count($drawn) < $count || (self::isShuffled($state) && $state['stock'] === []);

        return [$state, count($drawn)];
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function draw(array $state, Rng $rng, array &$events): array
    {
        [$state, $count] = $this->drawCards($state, self::DRAW, 0, $rng, $events);
        $events[] = ['type' => 'drew', 'seat' => $state['players'][$state['turn']], 'count' => $count];
        if ($count === 0) {
            return $this->endRound($state, null, $rng, $events);
        }

        return [...$state, 'phase' => 'play'];
    }

    /**
     * Is de stapel deze ronde al geschud? Een spel van voor deze regel kent het veld nog niet.
     *
     * @param array<string, mixed> $state
     */
    public static function isShuffled(array $state): bool
    {
        return $state['shuffled'] ?? false;
    }

    /**
     * De kaarten boven de bovenste drie, rood of zwart: wat daaronder ligt zit vast. Na het schudden houdt een drie niets meer tegen.
     *
     * @param array<string, mixed> $state
     * @return list<string>
     */
    public static function reachable(array $state): array
    {
        $cards = [];
        foreach (array_reverse($state['pile']) as $card) {
            if ($card[1] === '3' && !self::isShuffled($state)) {
                break;
            }
            array_unshift($cards, $card);
        }

        return $cards;
    }

    /**
     * Vast: er zit een wilde kaart in wat je kunt pakken, of je partij heeft nog niets liggen. Dan heb je
     * twee echte kaarten uit je hand nodig.
     *
     * @param array<string, mixed> $state
     */
    public static function isFrozen(array $state, int $side): bool
    {
        return $state['melds'][$side] === [] || array_filter(self::reachable($state), CanastaRules::isWild(...)) !== [];
    }

    /**
     * Waarmee de speler aan de beurt de bovenste kaart kan gebruiken, beste keuze eerst. Een lege lijst
     * kaarten betekent: aanleggen bij een combinatie die er al ligt. Anders zijn er altijd twee echte
     * kaarten uit de hand nodig; een wilde kaart telt daarvoor niet.
     *
     * @param array<string, mixed> $state
     * @return list<list<string>>
     */
    public static function takeOptions(array $state): array
    {
        $reach = self::reachable($state);
        $top = $reach === [] ? null : $reach[count($reach) - 1];
        if ($top === null || self::isShuffled($state) || CanastaRules::isWild($top) || $top[1] === '3') {
            return [];
        }
        $side = $state['side'][$state['turn']];
        $hand = $state['hands'][$state['turn']];
        $same = array_values(array_filter($hand, static fn (string $card): bool => $card[1] === $top[1]));
        $frozen = self::isFrozen($state, $side);

        $options = [];
        if (!$frozen && CanastaRules::isMeld($top[1], [...($state['melds'][$side][$top[1]] ?? []), $top])) {
            $options[] = [];
        }
        if (count($same) >= 2) {
            $options[] = array_slice($same, 0, 2);
        }

        return $options;
    }

    /**
     * Waar de speler aan de beurt een joker of twee bovenop de stapel meteen kwijt kan, beste keuze eerst:
     * bij een combinatie die er al ligt (geen kaarten uit de hand), of met twee echte kaarten van een rang.
     * Een paar jokers of tweeën in de hand is niet nodig, en de stapel is er niet door bevroren.
     *
     * @param array<string, mixed> $state
     * @return list<array{rank: string, cards: list<string>}>
     */
    public static function wildOptions(array $state): array
    {
        $reach = self::reachable($state);
        if ($reach === [] || self::isShuffled($state) || !CanastaRules::isWild($reach[count($reach) - 1])) {
            return [];
        }
        // Eerst de combinatie die het dichtst bij een canasta is; een canasta die al af is als laatste.
        $melds = array_filter(
            $state['melds'][$state['side'][$state['turn']]],
            static fn (array $cards, int|string $rank): bool => (string) $rank !== CanastaRules::BLACK_THREE
                && CanastaRules::wildRoom($cards) > 0,
            ARRAY_FILTER_USE_BOTH
        );
        $progress = static fn (array $cards): int => count($cards) < CanastaRules::CANASTA ? count($cards) : 0;
        uasort($melds, static fn (array $a, array $b): int => $progress($b) <=> $progress($a));

        $pairs = [];
        foreach ($state['hands'][$state['turn']] as $card) {
            if (!CanastaRules::isWild($card) && $card[1] !== '3' && !isset($state['melds'][$state['side'][$state['turn']]][$card[1]])) {
                $pairs[$card[1]][] = $card;
            }
        }
        $pairs = array_filter($pairs, static fn (array $cards): bool => count($cards) >= 2);
        uasort($pairs, static fn (array $a, array $b): int => CanastaRules::value($b[0]) <=> CanastaRules::value($a[0]));

        $options = [];
        foreach (array_keys($melds) as $rank) {
            $options[] = ['rank' => (string) $rank, 'cards' => []];
        }
        foreach ($pairs as $rank => $cards) {
            $options[] = ['rank' => (string) $rank, 'cards' => array_slice($cards, 0, 2)];
        }

        return $options;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move `rank` is alleen nodig bij een joker of twee: daar gaat hij heen
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function takePile(array $state, array $move, Rng $rng, array &$events): array
    {
        $player = $state['turn'];
        $side = $state['side'][$player];
        $reach = self::reachable($state);
        $cards = $this->cardList($move['cards'] ?? null);
        sort($cards);
        $top = $reach === [] ? null : $reach[count($reach) - 1];
        $wild = $top !== null && CanastaRules::isWild($top);
        $rank = $wild ? ($move['rank'] ?? null) : ($top[1] ?? null);
        $options = $wild
            ? array_column(array_filter(self::wildOptions($state), static fn (array $option): bool => $option['rank'] === $rank), 'cards')
            : self::takeOptions($state);
        $allowed = false;
        foreach ($options as $option) {
            // Welke kleur maakt niet uit.
            $allowed = $allowed || $this->shape($option) === $this->shape($cards);
        }
        if (!$allowed) {
            throw new InvalidMove('Je kunt de stapel nu niet pakken met deze kaarten.');
        }

        $groups = [['rank' => $rank, 'cards' => [$top, ...$cards]]];
        foreach ($this->groupList($move['groups'] ?? []) as $group) {
            if ($group['rank'] === CanastaRules::BLACK_THREE) {
                throw new InvalidMove('Zwarte drieën mag je alleen neerleggen als je daarna uitgaat.');
            }
            if ($group['rank'] === $rank) {
                $groups[0]['cards'] = [...$groups[0]['cards'], ...$group['cards']];
            } else {
                $groups[] = $group;
            }
        }
        $used = array_merge(...array_column($groups, 'cards'));
        $hand = CanastaRules::without([...$state['hands'][$player], $top], $used)
            ?? throw new InvalidMove('Die kaarten heb je niet.');
        $melds = $this->withGroups($state, $side, $groups, $top);

        // De rest van de stapel, en bij een stapel van een kaart nog een kaart van de stok.
        $rest = array_slice($reach, 0, -1);
        $below = array_slice($state['pile'], 0, count($state['pile']) - count($reach));
        $draws = count($reach) === 1;
        $extra = $draws ? min(1, count($state['stock']) + count($below)) : 0;
        $this->checkCardsLeft($state, $melds, count($hand) + count($rest) + $extra);

        $state['melds'][$side] = $melds;
        $state['pile'] = $below;
        $state['hands'][$player] = CanastaRules::sort([...$hand, ...$rest]);
        $state['taken'][$player] = [...$state['taken'][$player], ...$rest];
        $seat = $state['players'][$player];
        $events[] = ['type' => 'tookPile', 'seat' => $seat, 'count' => count($reach), 'top' => $top];
        $events[] = ['type' => 'melded', 'seat' => $seat, 'groups' => $groups];
        if ($draws) {
            [$state] = $this->drawCards($state, 1, 0, $rng, $events);
            $events[] = ['type' => 'drew', 'seat' => $seat, 'count' => $extra];
        }

        return [...$state, 'phase' => 'play'];
    }

    /**
     * Aantal echte en wilde kaarten.
     *
     * @param list<string> $cards
     * @return array{array<int|string, int>, int}
     */
    private function shape(array $cards): array
    {
        $natural = array_filter($cards, static fn (string $card): bool => !CanastaRules::isWild($card));

        return [array_count_values(array_map(static fn (string $card): string => 'r' . $card[1], $natural)), count($cards) - count($natural)];
    }

    /** @return list<string> */
    private function cardList(mixed $cards): array
    {
        if (!is_array($cards) || !array_is_list($cards) || array_filter($cards, static fn (mixed $card): bool => !is_string($card) || strlen($card) !== 2) !== []) {
            throw new InvalidMove('Kies kaarten.');
        }

        return $cards;
    }

    /** @return list<array{rank: string, cards: list<string>}> */
    private function groupList(mixed $groups): array
    {
        if (!is_array($groups) || !array_is_list($groups)) {
            throw new InvalidMove('Kies combinaties.');
        }
        $list = [];
        foreach ($groups as $group) {
            $rank = is_array($group) ? ($group['rank'] ?? null) : null;
            $cards = $this->cardList(is_array($group) ? ($group['cards'] ?? null) : null);
            if (!is_string($rank) || $cards === [] || in_array($rank, array_column($list, 'rank'), true)) {
                throw new InvalidMove('Kies per rang een combinatie.');
            }
            $list[] = ['rank' => $rank, 'cards' => $cards];
        }

        return $list;
    }

    /**
     * De combinaties van een partij als deze groepen erbij komen. Controleert elke combinatie, en het
     * minimum als het de eerste van de ronde zijn. De kaart die je van de stapel pakt (`$taken`) telt
     * daarvoor niet mee: de punten komen uit je eigen hand.
     *
     * @param array<string, mixed> $state
     * @param list<array{rank: string, cards: list<string>}> $groups
     * @return array<string, list<string>>
     */
    private function withGroups(array $state, int $side, array $groups, ?string $taken = null): array
    {
        $melds = $state['melds'][$side];
        $value = $taken === null ? 0 : -CanastaRules::value($taken);
        foreach ($groups as ['rank' => $rank, 'cards' => $cards]) {
            $melds[$rank] = [...($melds[$rank] ?? []), ...$cards];
            if (!CanastaRules::isMeld($rank, $melds[$rank], self::isShuffled($state))) {
                throw new InvalidMove('Een combinatie heeft minstens drie kaarten, met meer echte dan wilde en hooguit drie wilde.');
            }
            $value += CanastaRules::valueOf($cards);
        }
        $minimum = CanastaRules::minimum($state['totals'][$side]);
        if ($state['melds'][$side] === [] && $value < $minimum) {
            throw new InvalidMove("Je eerste combinaties moeten samen minstens {$minimum} punten zijn." . ($taken === null ? '' : ' De kaart van de stapel telt niet mee.'));
        }

        return $melds;
    }

    /** @param array<int|string, list<string>> $melds */
    public static function hasCanasta(array $melds): bool
    {
        foreach ($melds as $cards) {
            if (count($cards) >= CanastaRules::CANASTA) {
                return true;
            }
        }

        return false;
    }

    /**
     * Uitgaan kan alleen door je laatste kaart weg te leggen, met een canasta op tafel.
     *
     * @param array<string, mixed> $state
     * @param array<int|string, list<string>> $melds
     */
    private function checkCardsLeft(array $state, array $melds, int $left): void
    {
        if ($left < 1) {
            throw new InvalidMove('Houd een kaart over om weg te leggen.');
        }
        $mayGoOut = self::hasCanasta($melds) && $state['answer'] !== false;
        if ($left < 2 && $state['redPlayed'] === 0 && !$mayGoOut) {
            throw new InvalidMove('Je kunt nog niet uit: houd minstens twee kaarten over.');
        }
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function meld(array $state, array $move, array &$events): array
    {
        $player = $state['turn'];
        $side = $state['side'][$player];
        $groups = $this->groupList($move['groups'] ?? null);
        if ($groups === []) {
            throw new InvalidMove('Kies kaarten om neer te leggen.');
        }
        $hand = CanastaRules::without($state['hands'][$player], array_merge(...array_column($groups, 'cards')))
            ?? throw new InvalidMove('Die kaarten heb je niet.');
        $melds = $this->withGroups($state, $side, $groups);
        $this->checkCardsLeft($state, $melds, count($hand));
        if (!self::isShuffled($state) && in_array(CanastaRules::BLACK_THREE, array_column($groups, 'rank'), true)
            && ($state['redPlayed'] > 0 || count($hand) !== 1 || CanastaRules::isRedThree($hand[0]))) {
            throw new InvalidMove('Zwarte drieën mag je alleen neerleggen als je daarna uitgaat.');
        }

        $state['melds'][$side] = $melds;
        $state['hands'][$player] = $hand;
        $events[] = ['type' => 'melded', 'seat' => $state['players'][$player], 'groups' => $groups];

        return $state;
    }

    /**
     * De rode drie is je weggelegde kaart: 100 punten, twee nieuwe kaarten en je beurt gaat door.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function playRedThree(array $state, array $move, Rng $rng, array &$events): array
    {
        $player = $state['turn'];
        $side = $state['side'][$player];
        $card = $move['card'] ?? null;
        if (self::isShuffled($state)) {
            throw new InvalidMove('Na het schudden is een rode drie een gewone kaart.');
        }
        $hand = is_string($card) && CanastaRules::isRedThree($card) ? CanastaRules::without($state['hands'][$player], [$card]) : null;
        if ($hand === null) {
            throw new InvalidMove('Die rode drie heb je niet.');
        }
        $points = ++$state['redThrees'][$side] === 4 ? self::FOURTH_RED_THREE : self::RED_THREE;
        $state['redPoints'][$side] += $points;
        $state['hands'][$player] = $hand;
        $state['pile'][] = $card;
        $state['redPlayed']++;
        $seat = $state['players'][$player];
        $events[] = ['type' => 'redThree', 'seat' => $seat, 'card' => $card, 'points' => $points];
        // De drieën van deze beurt blijven liggen, anders kun je ze meteen weer trekken.
        [$state, $count] = $this->drawCards($state, self::DRAW, $state['redPlayed'], $rng, $events);
        $events[] = ['type' => 'drew', 'seat' => $seat, 'count' => $count];

        return $state['hands'][$player] === [] ? $this->endRound($state, null, $rng, $events) : $state;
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
        if ($state['redPlayed'] > 0) {
            throw new InvalidMove('De rode drie was je weggelegde kaart; beëindig je beurt.');
        }
        if (!is_string($card) || (CanastaRules::isRedThree($card) && !self::isShuffled($state))) {
            throw new InvalidMove('Een rode drie leg je niet gewoon weg.');
        }
        $hand = CanastaRules::without($state['hands'][$player], [$card]) ?? throw new InvalidMove('Die kaart heb je niet.');
        $side = $state['side'][$player];
        $out = $hand === [];
        if ($out && (!self::hasCanasta($state['melds'][$side]) || $state['answer'] === false)) {
            throw new InvalidMove('Je kunt nog niet uit.');
        }

        $state['hands'][$player] = $hand;
        $state['pile'][] = $card;
        $state['taken'][$player] = CanastaRules::without($state['taken'][$player], [$card]) ?? $state['taken'][$player];
        $events[] = ['type' => 'discarded', 'seat' => $state['players'][$player], 'card' => $card];

        return $out ? $this->endRound($state, $player, $rng, $events) : $this->nextTurn($state, $rng, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function endTurn(array $state, Rng $rng, array &$events): array
    {
        if ($state['redPlayed'] === 0) {
            throw new InvalidMove('Leg eerst een kaart weg.');
        }
        $events[] = ['type' => 'turnEnded', 'seat' => $state['players'][$state['turn']]];

        return $this->nextTurn($state, $rng, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function nextTurn(array $state, Rng $rng, array &$events): array
    {
        if ($state['last']) {
            return $this->endRound($state, null, $rng, $events);
        }
        // Wat er op tafel ligt, zit niet meer in een hand.
        foreach ($state['taken'] as $player => $cards) {
            $left = $state['hands'][$player];
            $state['taken'][$player] = array_values(array_filter($cards, static function (string $card) use (&$left): bool {
                $rest = CanastaRules::without($left, [$card]);
                $left = $rest ?? $left;

                return $rest !== null;
            }));
        }

        return [
            ...$state,
            'turn' => ($state['turn'] + 1) % count($state['players']),
            'phase' => 'draw',
            'redPlayed' => 0,
            'answer' => null,
        ];
    }

    /** @param array<string, mixed> $state */
    public function canAsk(array $state): bool
    {
        // Met een kaart over kun je na een "nee" niets meer.
        return $state['phase'] === 'play' && ($state['settings']['askPartner'] ?? 'off') === 'on' && $state['answer'] === null
            && $state['redPlayed'] === 0 && count($state['hands'][$state['turn']]) >= 2;
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function askOut(array $state, array &$events): array
    {
        if (!$this->canAsk($state)) {
            throw new InvalidMove('Dat kun je nu niet vragen.');
        }
        $events[] = ['type' => 'asked', 'seat' => $state['players'][$state['turn']]];

        return [...$state, 'phase' => 'answer'];
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function answerOut(array $state, array $move, array &$events): array
    {
        $yes = $move['yes'] ?? null;
        if (!is_bool($yes)) {
            throw new InvalidMove('Antwoord ja of nee.');
        }
        $events[] = ['type' => 'answered', 'seat' => $state['players'][$this->partner($state)], 'yes' => $yes];

        return [...$state, 'phase' => 'play', 'answer' => $yes];
    }

    /**
     * @param array<string, mixed> $state
     * @param int|null $out de speler die uitging, of null als er geen kaarten meer waren
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function endRound(array $state, ?int $out, Rng $rng, array &$events): array
    {
        $scores = [];
        foreach ($state['totals'] as $side => $total) {
            $members = array_keys($state['side'], $side, true);
            // Na het schudden levert uitgaan niets meer op.
            $bonus = $out !== null && $state['side'][$out] === $side && !self::isShuffled($state) ? self::GOING_OUT : 0;
            $score = [
                'seats' => array_map(static fn (int $p): int => $state['players'][$p], $members),
                'cards' => array_sum(array_map(CanastaRules::valueOf(...), $state['melds'][$side])),
                'canastas' => array_sum(array_map(CanastaRules::bonus(...), $state['melds'][$side])),
                'redThrees' => $state['redPoints'][$side],
                'out' => $bonus,
                'hand' => -array_sum(array_map(static fn (int $p): int => CanastaRules::valueOf($state['hands'][$p]), $members)),
            ];
            $score['round'] = $score['cards'] + $score['canastas'] + $score['redThrees'] + $score['out'] + $score['hand'];
            $score['total'] = $total + $score['round'];
            $state['totals'][$side] = $score['total'];
            $scores[] = $score;
        }
        $events[] = [
            'type' => 'roundEnded',
            'round' => $state['round'],
            'out' => $out === null ? null : $state['players'][$out],
            'hands' => array_map(static fn (int $seat, array $hand): array => ['seat' => $seat, 'cards' => $hand], $state['players'], $state['hands']),
            'scores' => $scores,
        ];
        if (max($state['totals']) >= (int) $state['settings']['target']) {
            return [...$state, 'phase' => 'over'];
        }

        return $this->newRound($state, ($state['starter'] + 1) % count($state['players']), $rng, $events);
    }

    public function outcome(array $state): ?array
    {
        if ($state['phase'] !== 'over') {
            return null;
        }
        $best = max($state['totals']);

        return ['winners' => array_values(array_filter(
            $state['players'],
            static fn (int $player): bool => $state['totals'][$state['side'][$player]] === $best,
            ARRAY_FILTER_USE_KEY
        ))];
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, $state['players'], true);
        $mine = $me !== false && $state['turn'] === $me && $state['phase'] !== 'over';
        $reach = self::reachable($state);
        $side = $me === false ? null : $state['side'][$me];
        $blocked = count($state['pile']) - count($reach);

        return [
            'variant' => $state['variant'],
            'round' => $state['round'],
            'phase' => $state['phase'],
            'settings' => $state['settings'],
            'turnSeat' => $this->activeSeats($state)[0] ?? null,
            'stock' => count($state['stock']),
            'pile' => [
                'top' => $state['pile'] === [] ? null : $state['pile'][count($state['pile']) - 1],
                'reachable' => count($reach),
                'blocked' => $blocked,
                'barrier' => $blocked === 0 ? null : $state['pile'][$blocked - 1],
                'frozen' => $side !== null && !self::isShuffled($state) && $reach !== [] && !CanastaRules::isWild($reach[count($reach) - 1]) && self::isFrozen($state, $side),
            ],
            'players' => array_map(static fn (int $seat, int $side, array $hand): array => [
                'seat' => $seat,
                'side' => $side,
                'cards' => count($hand),
            ], $state['players'], $state['side'], $state['hands']),
            'sides' => array_map(static fn (int $total, array $melds, int $threes, int $points): array => [
                'total' => $total,
                'melds' => array_map(static fn (int|string $rank, array $cards): array => ['rank' => (string) $rank, 'cards' => $cards], array_keys($melds), array_values($melds)),
                'redThrees' => $threes,
                'redPoints' => $points,
                'minimum' => CanastaRules::minimum($total),
            ], $state['totals'], $state['melds'], $state['redThrees'], $state['redPoints']),
            'hand' => $me === false ? [] : $state['hands'][$me],
            'takeOptions' => $mine && $state['phase'] === 'draw' ? self::takeOptions($state) : [],
            'wildOptions' => $mine && $state['phase'] === 'draw' ? self::wildOptions($state) : [],
            'redPlayed' => $mine && $state['redPlayed'] > 0,
            'canAsk' => $mine && $this->canAsk($state),
            'answer' => $mine ? $state['answer'] : null,
            'last' => $state['last'],
            'shuffled' => self::isShuffled($state),
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        return (new CanastaBot($this))->move($state, $level, $rng);
    }
}
