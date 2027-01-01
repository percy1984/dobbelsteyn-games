<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Canasta. Een bot kijkt naar zijn eigen hand, de tafel, de aflegstapel, het aantal kaarten
 * van de anderen en (vanaf niveau 6) welke kaarten hij van de stapel in een hand zag gaan. Handen en
 * stok van anderen gebruikt hij nooit.
 */
final class CanastaBot
{
    /**
     * Vanaf welk niveau, en hoe die bot speelt:
     *  - `pile`: hoeveel kaarten er minstens moeten liggen om de stapel te pakken; twee kaarten van de stok
     *    zijn vaak beter dan een kleine stapel, want die kost ook een paar uit je hand
     *  - `counts`: telt bij het wegleggen welke kaarten al gezien zijn
     */
    private const PROFILES = [
        1 => ['pile' => 1, 'counts' => false],
        6 => ['pile' => 3, 'counts' => true],
    ];

    /** Na het schudden zijn drieën gewone kaarten en is de stapel niet meer te pakken. */
    private bool $shuffled = false;

    public function __construct(private readonly Canasta $game)
    {
    }

    /** @return array{pile: int, counts: bool} */
    private function profile(int $level): array
    {
        return self::PROFILES[max(array_filter(array_keys(self::PROFILES), static fn (int $from): bool => $from <= $level))];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function move(array $state, int $level, Rng $rng): array
    {
        $sloppy = BotErrors::happens($level, $rng);
        $this->shuffled = Canasta::isShuffled($state);

        return match ($state['phase']) {
            'answer' => ['type' => 'answerOut', 'yes' => $this->agrees($state, $sloppy, $rng)],
            'draw' => $this->drawPhase($state, $level, $sloppy, $rng),
            default => $this->playPhase($state, $level, $sloppy, $rng),
        };
    }

    /** Een rode drie die je nog kunt spelen voor punten en kaarten. */
    private function isRedThree(string $card): bool
    {
        return !$this->shuffled && CanastaRules::isRedThree($card);
    }

    /** Mogen er wilde kaarten bij een combinatie van deze rang? */
    private function takesWild(int|string $rank): bool
    {
        return $this->shuffled || (string) $rank !== CanastaRules::BLACK_THREE;
    }

    /** @param array<string, mixed> $state */
    private function agrees(array $state, bool $sloppy, Rng $rng): bool
    {
        if ($sloppy) {
            return $rng->int(0, 1) === 1;
        }
        $hand = $state['hands'][($state['turn'] + 2) % 4];

        // Veel punten in de hand kosten meer dan het uitgaan oplevert.
        return CanastaRules::valueOf($hand) <= 100;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function drawPhase(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $reach = Canasta::reachable($state);
        $top = $reach === [] ? null : $reach[count($reach) - 1];
        $wild = $top !== null && CanastaRules::isWild($top);
        $options = $wild
            ? Canasta::wildOptions($state)
            : array_map(static fn (array $cards): array => ['rank' => $top[1], 'cards' => $cards], Canasta::takeOptions($state));
        // Een joker of twee is zelf ook de moeite waard, dus dan mag de stapel kleiner zijn.
        $worth = count($reach) + ($wild ? 2 : 0);
        if ($options === [] || $worth < $this->profile($level)['pile'] || ($level <= 2 && $rng->int(0, 1) === 1) || ($sloppy && $rng->int(0, 1) === 1)) {
            return ['type' => 'draw'];
        }
        $player = $state['turn'];
        $side = $state['side'][$player];
        foreach ($options as ['rank' => $rank, 'cards' => $cards]) {
            $hand = CanastaRules::without($state['hands'][$player], $cards) ?? [];
            $groups = [];
            if ($state['melds'][$side] === []) {
                $missing = CanastaRules::minimum($state['totals'][$side]) - CanastaRules::valueOf($cards);
                if ($missing > 0) {
                    // De bovenste kaart zelf telt niet mee. De rest van de rang van de bovenste kaart kan er zo bij; daarna andere combinaties.
                    $groups = $this->openingGroups($hand, $missing, $rank);
                    if ($groups === null) {
                        continue;
                    }
                }
            }
            $left = count($hand) - count(array_merge([], ...array_column($groups, 'cards'))) + count($reach) - 1;
            if ($left >= 2) {
                return ['type' => 'takePile', 'rank' => $rank, 'cards' => $cards, 'groups' => $groups];
            }
        }

        return ['type' => 'draw'];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function playPhase(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $player = $state['turn'];
        $side = $state['side'][$player];
        $hand = $state['hands'][$player];
        $reds = array_values(array_filter($hand, $this->isRedThree(...)));

        if ($state['redPlayed'] === 0 && $state['answer'] !== false && !($sloppy && $level < 6)) {
            $out = $this->outGroups($hand, $state['melds'][$side], CanastaRules::minimum($state['totals'][$side]));
            if ($out !== null && $this->wantsOut($state, $level)) {
                if ($this->game->canAsk($state)) {
                    return ['type' => 'askOut'];
                }

                return $out === [] ? ['type' => 'discard', 'card' => $hand[0]] : ['type' => 'meld', 'groups' => $out];
            }
        }
        if (count($reds) === count($hand) && $state['redPlayed'] === 0) {
            // Er is niets anders om weg te leggen.
            return ['type' => 'playRedThree', 'card' => $reds[0]];
        }
        // Een rode drie levert punten en kaarten op en je hoeft niets weg te leggen.
        if ($reds !== [] && !($sloppy && $rng->int(0, 1) === 1)) {
            return ['type' => 'playRedThree', 'card' => $reds[0]];
        }
        $groups = $this->normalGroups($state, $level);
        if ($groups !== [] && !($level <= 2 && $sloppy)) {
            return ['type' => 'meld', 'groups' => $groups];
        }
        if ($state['redPlayed'] > 0) {
            return ['type' => 'endTurn'];
        }

        return $this->discard($state, $level, $sloppy, $rng);
    }

    /** @param array<string, mixed> $state */
    private function nearEnd(array $state): bool
    {
        foreach ($state['hands'] as $player => $hand) {
            if (count($hand) <= 4 && Canasta::hasCanasta($state['melds'][$state['side'][$player]])) {
                return true;
            }
        }

        return false;
    }

    /** @param array<string, mixed> $state */
    private function wantsOut(array $state, int $level): bool
    {
        if ($level < 9 || $state['last']) {
            return true;
        }
        // Loopt een ander deze ronde uit op tafel, dan is doorspelen soms beter dan nu stoppen.
        $side = $state['side'][$state['turn']];
        $table = array_map(static fn (array $melds, int $red): int => $red + array_sum(array_map(
            static fn (array $cards): int => CanastaRules::valueOf($cards) + CanastaRules::bonus($cards),
            $melds
        )), $state['melds'], $state['redPoints']);
        $mine = $table[$side];
        unset($table[$side]);

        return $mine + 200 >= max($table) || $this->nearEnd($state);
    }

    /**
     * @param list<string> $hand
     * @return array{array<int|string, list<string>>, list<string>, list<string>} echte kaarten per rang, wilde kaarten (tweeën eerst), drieën
     */
    private function split(array $hand): array
    {
        $ranks = [];
        $wild = [];
        $threes = [];
        foreach ($hand as $card) {
            if (CanastaRules::isWild($card)) {
                $wild[] = $card;
            } elseif ($card[1] === '3' && !$this->shuffled) {
                $threes[] = $card;
            } else {
                $ranks[$card[1]][] = $card;
            }
        }
        usort($wild, static fn (string $a, string $b): int => ($a === CanastaRules::JOKER) <=> ($b === CanastaRules::JOKER));

        return [$ranks, $wild, $threes];
    }

    /**
     * @param array<int|string, list<string>> $groups
     * @return list<array{rank: string, cards: list<string>}>
     */
    private function asList(array $groups): array
    {
        $list = [];
        foreach ($groups as $rank => $cards) {
            if ($cards !== []) {
                $list[] = ['rank' => (string) $rank, 'cards' => $cards];
            }
        }

        return $list;
    }

    /**
     * Combinaties die samen minstens deze waarde halen, met zo min mogelijk wilde kaarten; null als dat niet
     * kan. Van rang `$free` ligt er al een combinatie klaar, dus daar mogen losse kaarten bij.
     *
     * @param list<string> $hand
     * @return list<array{rank: string, cards: list<string>}>|null
     */
    private function openingGroups(array $hand, int $minimum, ?string $free = null): ?array
    {
        [$ranks, $wild] = $this->split($hand);
        $groups = [];
        $value = 0;
        $pairs = [];
        foreach ($ranks as $rank => $cards) {
            if (count($cards) >= 3 || (string) $rank === $free) {
                $groups[$rank] = $cards;
                $value += CanastaRules::valueOf($cards);
            } elseif (count($cards) === 2) {
                $pairs[$rank] = $cards;
            }
        }
        uasort($pairs, static fn (array $a, array $b): int => CanastaRules::valueOf($b) <=> CanastaRules::valueOf($a));
        foreach ($pairs as $rank => $cards) {
            if ($value >= $minimum || $wild === []) {
                break;
            }
            $groups[$rank] = [...$cards, array_shift($wild)];
            $value += CanastaRules::valueOf($groups[$rank]);
        }
        foreach ($groups as $rank => $cards) {
            while ($value < $minimum && $wild !== [] && (string) $rank !== $free && CanastaRules::wildRoom($groups[$rank]) > 0) {
                $card = array_shift($wild);
                $groups[$rank][] = $card;
                $value += CanastaRules::value($card);
            }
        }

        return $value >= $minimum ? $this->asList($groups) : null;
    }

    /**
     * Wat je nu neerlegt als je niet uitgaat. Er blijven altijd minstens twee kaarten over.
     *
     * @param array<string, mixed> $state
     * @return list<array{rank: string, cards: list<string>}>
     */
    private function normalGroups(array $state, int $level): array
    {
        $player = $state['turn'];
        $side = $state['side'][$player];
        $hand = $state['hands'][$player];
        $melds = $state['melds'][$side];
        if ($melds === []) {
            $groups = $this->openingGroups($hand, CanastaRules::minimum($state['totals'][$side]));

            return $groups !== null && count($hand) - count(array_merge([], ...array_column($groups, 'cards'))) >= 2 ? $groups : [];
        }

        [$ranks, $wild] = $this->split($hand);
        $groups = [];
        $left = count($hand);
        foreach ($ranks as $rank => $cards) {
            $cards = array_slice($cards, 0, max(0, $left - 2));
            if ($cards !== [] && (isset($melds[$rank]) || count($cards) >= 3)) {
                $groups[$rank] = $cards;
                $left -= count($cards);
            }
        }
        // Wilde kaarten bewaren tot ze een canasta afmaken.
        $sizes = [];
        foreach ([...array_keys($melds), ...array_keys($groups)] as $rank) {
            $sizes[$rank] = count($melds[$rank] ?? []) + count($groups[$rank] ?? []);
        }
        arsort($sizes);
        foreach ($sizes as $rank => $size) {
            $need = CanastaRules::CANASTA - $size;
            $room = CanastaRules::wildRoom([...($melds[$rank] ?? []), ...($groups[$rank] ?? [])]);
            if ($this->takesWild($rank) && $need > 0 && $need <= min($room, count($wild), $left - 2)
                && ($need <= 2 || $level < 6 || !Canasta::hasCanasta($melds))) {
                $groups[$rank] = [...($groups[$rank] ?? []), ...array_splice($wild, 0, $need)];
                $left -= $need;
            }
        }

        return $this->asList(array_filter(
            $groups,
            fn (array $cards, int|string $rank): bool => CanastaRules::isMeld((string) $rank, [...($melds[$rank] ?? []), ...$cards], $this->shuffled),
            ARRAY_FILTER_USE_BOTH
        ));
    }

    /**
     * Combinaties waarmee precies een kaart overblijft om mee uit te gaan; null als dat niet kan.
     *
     * @param list<string> $hand
     * @param array<int|string, list<string>> $melds
     * @return list<array{rank: string, cards: list<string>}>|null
     */
    private function outGroups(array $hand, array $melds, int $minimum): ?array
    {
        if (count($hand) === 1) {
            return Canasta::hasCanasta($melds) && !$this->isRedThree($hand[0]) ? [] : null;
        }
        [$ranks, $wild, $threes] = $this->split($hand);
        if (array_filter($threes, CanastaRules::isRedThree(...)) !== []) {
            return null;
        }
        $groups = [];
        $loose = [];
        foreach ($ranks as $rank => $cards) {
            if (isset($melds[$rank]) || count($cards) >= 3) {
                $groups[$rank] = $cards;
            } elseif (count($cards) === 2 && $wild !== []) {
                $groups[$rank] = [...$cards, array_shift($wild)];
            } else {
                array_push($loose, ...$cards);
            }
        }
        if (count($threes) >= 3) {
            $groups[CanastaRules::BLACK_THREE] = $threes;
        } else {
            array_push($loose, ...$threes);
        }
        // Zet wilde kaarten eerst waar ze een canasta het dichtst bij brengen.
        while ($wild !== []) {
            $best = null;
            $size = 0;
            foreach ([...array_keys($melds), ...array_keys($groups)] as $rank) {
                $all = [...($melds[$rank] ?? []), ...($groups[$rank] ?? [])];
                if ($this->takesWild($rank) && CanastaRules::wildRoom($all) > 0
                    && (count($all) < CanastaRules::CANASTA ? count($all) + 20 : 1) > $size) {
                    [$best, $size] = [$rank, count($all) < CanastaRules::CANASTA ? count($all) + 20 : 1];
                }
            }
            if ($best === null) {
                array_push($loose, ...$wild);
                break;
            }
            $groups[$best][] = array_shift($wild);
        }
        if (count($loose) > 1) {
            return null;
        }
        if ($loose === []) {
            $loose = $this->takeBack($groups, $melds);
            if ($loose === null) {
                return null;
            }
        }
        $after = $melds;
        foreach ($groups as $rank => $cards) {
            $after[$rank] = [...($melds[$rank] ?? []), ...$cards];
            if ($cards !== [] && !CanastaRules::isMeld((string) $rank, $after[$rank], $this->shuffled)) {
                return null;
            }
        }
        $list = $this->asList($groups);
        if (!Canasta::hasCanasta($after) || $list === []
            || ($melds === [] && CanastaRules::valueOf(array_merge(...array_column($list, 'cards'))) < $minimum)) {
            return null;
        }

        return $list;
    }

    /**
     * Haalt een kaart terug die gemist kan worden, zodat er iets is om weg te leggen.
     *
     * @param array<int|string, list<string>> $groups
     * @param array<int|string, list<string>> $melds
     * @return list<string>|null
     */
    private function takeBack(array &$groups, array $melds): ?array
    {
        foreach ($groups as $rank => $cards) {
            $rest = array_slice($cards, 0, -1);
            $all = [...($melds[$rank] ?? []), ...$rest];
            if (count($all) !== CanastaRules::CANASTA - 1 && ($rest === [] ? isset($melds[$rank]) : CanastaRules::isMeld((string) $rank, $all, $this->shuffled))) {
                $groups[$rank] = $rest;

                return [$cards[count($cards) - 1]];
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function discard(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $player = $state['turn'];
        $hand = array_values(array_filter($state['hands'][$player], fn (string $card): bool => !$this->isRedThree($card)));
        if ($level <= 2 || $sloppy) {
            $natural = array_values(array_filter($hand, static fn (string $card): bool => !CanastaRules::isWild($card)));

            return ['type' => 'discard', 'card' => $rng->pick($natural === [] ? $hand : $natural)];
        }

        $profile = $this->profile($level);
        $next = ($player + 1) % count($state['players']);
        // Kan niemand de stapel meer pakken, dan maakt het voor de ander niet uit wat je weggooit.
        $theirs = $this->shuffled ? [] : $state['melds'][$state['side'][$next]];
        $pile = $this->shuffled ? 0 : count(Canasta::reachable($state)) + 1;
        $frozen = $theirs === [] || array_filter(Canasta::reachable($state), CanastaRules::isWild(...)) !== [];
        $own = array_count_values(array_map(static fn (string $card): string => 'r' . $card[1], $hand));
        $known = $profile['counts'] ? array_count_values(array_map(static fn (string $card): string => 'r' . $card[1], $state['taken'][$next])) : [];
        $seen = $profile['counts'] ? $this->seen($state, $player) : [];

        $best = $hand[0];
        $bestCost = INF;
        foreach (array_unique($hand) as $card) {
            $rank = 'r' . $card[1];
            if (CanastaRules::isWild($card)) {
                // De ander kan hem meteen gebruiken en krijgt dan de hele stapel.
                $cost = 90.0 + ($card === CanastaRules::JOKER ? 30 : 0) + 5 * $pile;
            } elseif ($card[1] === '3' && !$this->shuffled) {
                // Onder een zwarte drie zit alles vast: bewaar hem voor een stapel die de moeite waard is.
                $cost = $pile >= 4 ? 0.0 : 14.0;
            } else {
                $cost = [1 => 0.0, 2 => 22.0][$own[$rank]] ?? 40.0;
                // Gooi laat in de ronde liever dure kaarten weg.
                $cost -= CanastaRules::value($card) / 5;
                if (isset($theirs[$card[1]])) {
                    $cost += $frozen ? 6 : 14 + 5 * $pile;
                }
                if ($profile['counts']) {
                    // Hoe meer van een rang al gezien is, hoe kleiner de kans op een paar bij de ander.
                    $unseen = 8 - ($seen[$rank] ?? 0);
                    $cost += $pile * $unseen * 0.35 + $pile * 4 * min(2, $known[$rank] ?? 0);
                }
            }
            $cost += $rng->int(0, 100) / 100;
            if ($cost < $bestCost) {
                [$best, $bestCost] = [$card, $cost];
            }
        }

        return ['type' => 'discard', 'card' => $best];
    }

    /**
     * Hoeveel kaarten per rang de speler kan zien: eigen hand, tafel en stapel.
     *
     * @param array<string, mixed> $state
     * @return array<string, int>
     */
    private function seen(array $state, int $player): array
    {
        $cards = [...$state['hands'][$player], ...$state['pile']];
        foreach ($state['melds'] as $melds) {
            $cards = array_merge($cards, ...array_values($melds));
        }

        return array_count_values(array_map(static fn (string $card): string => 'r' . $card[1], $cards));
    }
}
