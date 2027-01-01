<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Jokeren. Een bot kijkt naar zijn eigen hand, de tafel, de bovenste kaart van de stapel en
 * het aantal kaarten van de anderen; handen en stok gebruikt hij nooit. Zie docs/jokeren.md.
 */
final class JokerBot
{
    /** Zoveel standen bekijkt de zoeker hoogstens; genoeg voor een hand van veertien met een joker of twee. */
    private const MAX_NODES = 2500;

    /** @var list<list<int>>|null plekken in een kleur die samen 40 punten geven */
    private static ?array $windows = null;

    private int $nodes = 0;
    /** @var array{groups: list<list<string>>, left: list<string>, value: int}|null */
    private ?array $best = null;

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function move(array $state, int $level, Rng $rng): array
    {
        $sloppy = BotErrors::happens($level, $rng);

        return $state['phase'] === 'draw'
            ? ['type' => $this->wantsPile($state, $level, $sloppy, $rng) ? 'takePile' : 'draw']
            : $this->play($state, $level, $sloppy, $rng);
    }

    /** @param array<string, mixed> $state */
    private function wantsPile(array $state, int $level, bool $sloppy, Rng $rng): bool
    {
        if (!Jokeren::mayTakePile($state)) {
            return false;
        }
        $player = $state['turn'];
        $hand = $state['hands'][$player];
        $top = $state['pile'][count($state['pile']) - 1];
        if ($top === JokerMelds::JOKER) {
            return true;
        }
        if ($sloppy || $level <= 2) {
            return $rng->int(0, 3) === 0;
        }
        $with = [...$hand, $top];
        if ($state['opened'][$player]) {
            foreach ($state['melds'] as $meld) {
                if (($state['settings']['swap'] === 'on' && JokerMelds::swap($meld, $top) !== null) || JokerMelds::add($meld, [$top]) !== null) {
                    return true;
                }
            }

            return $this->cover($with)['value'] > $this->cover($hand)['value'];
        }
        if ($this->opening($state, $with) !== null) {
            return true;
        }
        if (Jokeren::requirement($state) === 'suit40') {
            return $level >= 5 && $this->target($with)[0] < $this->target($hand)[0];
        }

        return $this->cover($with)['value'] > $this->cover($hand)['value'];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function play(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $player = $state['turn'];
        $hand = $state['hands'][$player];
        $keep = $state['settings']['goOut'] === 'discard' ? 1 : 0;
        if (!$state['opened'][$player]) {
            $groups = $sloppy && $level <= 4 ? null : $this->opening($state, $hand);

            return $groups !== null ? ['type' => 'meld', 'groups' => $groups] : $this->discard($state, $level, $sloppy, $rng);
        }
        if (!$sloppy || $level > 4) {
            if ($state['settings']['swap'] === 'on') {
                foreach ($state['melds'] as $id => $meld) {
                    foreach (in_array(JokerMelds::JOKER, $meld['cards'], true) ? array_unique($hand) : [] as $card) {
                        if (JokerMelds::swap($meld, $card) !== null) {
                            return ['type' => 'swap', 'meld' => $id, 'card' => $card];
                        }
                    }
                }
            }
            $groups = $this->cover($hand, null, $keep)['groups'];
            if ($groups !== []) {
                return ['type' => 'meld', 'groups' => $groups];
            }
            // Een losse joker bewaar je, tot het einde in zicht komt.
            $jokers = count($hand) <= 3 || $this->nearEnd($state);
            foreach (count($hand) > $keep ? array_unique($hand) : [] as $card) {
                foreach ($card !== JokerMelds::JOKER || $jokers ? $state['melds'] : [] as $id => $meld) {
                    if (JokerMelds::add($meld, [$card]) !== null) {
                        return ['type' => 'add', 'meld' => $id, 'cards' => [$card]];
                    }
                }
            }
        }

        return $this->discard($state, $level, $sloppy, $rng);
    }

    /** @param array<string, mixed> $state */
    private function nearEnd(array $state): bool
    {
        foreach ($state['hands'] as $player => $hand) {
            if ($player !== $state['turn'] && count($hand) <= 3) {
                return true;
            }
        }

        return false;
    }

    /**
     * Combinaties waarmee deze hand nu op tafel kan; null als dat niet lukt.
     *
     * @param array<string, mixed> $state
     * @param list<string> $hand
     * @return list<list<string>>|null
     */
    private function opening(array $state, array $hand): ?array
    {
        $requirement = Jokeren::requirement($state);
        $keep = $state['settings']['goOut'] === 'discard' ? 1 : 0;
        if ($requirement !== 'suit40') {
            $found = $this->cover($hand, $requirement, $keep);

            return $found['groups'] === [] ? null : $found['groups'];
        }
        // Eerst de straatjes van een kleur, daarna wat er met de rest kan.
        $best = null;
        $value = 0;
        foreach (JokerMelds::SUITS as $suit) {
            $own = array_values(array_filter($hand, static fn (string $card): bool => $card === JokerMelds::JOKER || $card[0] === $suit));
            if (count($own) < 4) {
                continue;
            }
            $runs = $this->cover($own, $requirement, count($own) === count($hand) ? $keep : 0);
            if ($runs['groups'] === []) {
                continue;
            }
            $rest = JokerMelds::without($hand, array_merge(...$runs['groups'])) ?? [];
            $more = $this->cover($rest, null, $keep);
            if ($runs['value'] + $more['value'] > $value) {
                $best = [...$runs['groups'], ...$more['groups']];
                $value = $runs['value'] + $more['value'];
            }
        }

        return $best;
    }

    /**
     * De combinaties die het meeste uit deze hand halen. Met `$requirement` tellen alleen combinaties mee
     * die daaraan voldoen. Er blijven minstens `$keep` kaarten over.
     *
     * @param list<string> $hand
     * @return array{groups: list<list<string>>, left: list<string>, value: int}
     */
    private function cover(array $hand, ?string $requirement = null, int $keep = 0): array
    {
        $naturals = JokerMelds::naturals($hand);
        $ladder = array_flip(JokerMelds::RANKS);
        usort($naturals, static fn (string $a, string $b): int => [$a[0], $ladder[$a[1]]] <=> [$b[0], $ladder[$b[1]]]);
        $this->nodes = 0;
        $this->best = null;
        $this->search($naturals, count($hand) - count($naturals), [], [], $requirement, $keep);

        return $this->best ?? ['groups' => [], 'left' => $hand, 'value' => 0];
    }

    /**
     * @param list<string> $cards echte kaarten die nog een plek zoeken, op kleur en rang
     * @param list<list<string>> $groups
     * @param list<string> $loose
     */
    private function search(array $cards, int $jokers, array $groups, array $loose, ?string $requirement, int $keep): void
    {
        if (++$this->nodes > self::MAX_NODES) {
            return;
        }
        if ($cards === []) {
            $this->consider($groups, [...$loose, ...array_fill(0, $jokers, JokerMelds::JOKER)], $requirement, $keep);

            return;
        }
        $card = $cards[0];
        foreach ($this->groupsWith($cards, $jokers) as $group) {
            $rest = JokerMelds::without($cards, JokerMelds::naturals($group));
            if ($rest !== null) {
                $this->search($rest, $jokers - count(array_keys($group, JokerMelds::JOKER, true)), [...$groups, $group], $loose, $requirement, $keep);
            }
        }
        $this->search(array_slice($cards, 1), $jokers, $groups, [...$loose, $card], $requirement, $keep);
    }

    /**
     * @param list<list<string>> $groups
     * @param list<string> $left
     */
    private function consider(array $groups, array $left, ?string $requirement, int $keep): void
    {
        if ($groups === []) {
            return;
        }
        if (count($left) < $keep) {
            // Alles past: haal een kaart uit een combinatie die er een kan missen.
            foreach ($groups as $index => $group) {
                foreach ($group as $card) {
                    $rest = JokerMelds::without($group, [$card]) ?? [];
                    if (JokerMelds::make($rest) !== null) {
                        $fewer = $groups;
                        $fewer[$index] = $rest;
                        $this->consider($fewer, [$card], $requirement, $keep);
                    }
                }
            }

            return;
        }
        $value = 0;
        foreach ($groups as $group) {
            foreach ($group as $card) {
                $value += 1 + ($card === JokerMelds::JOKER ? 25 : JokerMelds::handValue($card));
            }
        }
        if ($value <= ($this->best['value'] ?? 0)) {
            return;
        }
        if ($requirement !== null) {
            $melds = array_values(array_filter(array_map(JokerMelds::make(...), $groups)));
            if (!Jokeren::meets($requirement, $melds, count($left))) {
                return;
            }
        }
        $this->best = ['groups' => $groups, 'left' => $left, 'value' => $value];
    }

    /**
     * Alle setjes met de eerste kaart, en alle straatjes waarin die de laagste is (of de lage aas meedoet).
     *
     * @param list<string> $cards
     * @return list<list<string>>
     */
    private function groupsWith(array $cards, int $jokers): array
    {
        [$suit, $rank] = [$cards[0][0], $cards[0][1]];
        $has = array_flip($cards);
        $found = [];

        $position = (int) array_search($rank, array_slice(JokerMelds::LADDER, 1, null, true), true);
        $starts = [[$position, [$cards[0]], 0]];
        if (isset($has[$suit . 'A']) && ($position === 2 || ($position === 3 && $jokers > 0))) {
            $starts[] = [$position, $position === 2 ? [$suit . 'A', $cards[0]] : [$suit . 'A', JokerMelds::JOKER, $cards[0]], $position - 2];
        }
        foreach ($starts as [$at, $run, $used]) {
            for ($next = $at + 1; $next <= 14; $next++) {
                $card = $suit . JokerMelds::LADDER[$next];
                if (isset($has[$card]) && !($next === 14 && in_array($card, $run, true))) {
                    $run[] = $card;
                    if (count($run) >= 3 && JokerMelds::make($run) !== null) {
                        $found[] = $run;
                    }
                    // Met een joker eraan.
                    if ($used < $jokers && JokerMelds::make([...$run, JokerMelds::JOKER]) !== null) {
                        $found[] = [...$run, JokerMelds::JOKER];
                    }
                } elseif ($used < $jokers) {
                    $run[] = JokerMelds::JOKER;
                    $used++;
                } else {
                    break;
                }
            }
        }

        $others = array_values(array_filter(
            array_map(static fn (string $other): string => $other . $rank, array_diff(JokerMelds::SUITS, [$suit])),
            static fn (string $card): bool => isset($has[$card])
        ));
        $count = count($others);
        for ($mask = 1; $mask < 1 << $count; $mask++) {
            $set = [$cards[0]];
            foreach ($others as $index => $card) {
                if ($mask & (1 << $index)) {
                    $set[] = $card;
                }
            }
            if (count($set) >= 3) {
                $found[] = $set;
            }
            if ($jokers > 0 && count($set) < 4) {
                $found[] = [...$set, JokerMelds::JOKER];
            }
        }

        return $found;
    }

    /**
     * Hoe ver deze hand nog is van 40 punten in een kleur: het aantal kaarten dat mist, en de kaarten die
     * bij de beste kansen horen.
     *
     * @param list<string> $hand
     * @return array{int, array<string, bool>}
     */
    private function target(array $hand): array
    {
        $has = array_flip($hand);
        $jokers = count(array_keys($hand, JokerMelds::JOKER, true));
        $fewest = 99;
        $useful = [];
        foreach (JokerMelds::SUITS as $suit) {
            foreach (self::windows() as $window) {
                $own = [];
                foreach ($window as $position) {
                    if (isset($has[$suit . JokerMelds::LADDER[$position]])) {
                        $own[$suit . JokerMelds::LADDER[$position]] = true;
                    }
                }
                $missing = max(0, count($window) - count($own) - $jokers);
                if ($missing < $fewest) {
                    [$fewest, $useful] = [$missing, $own];
                } elseif ($missing === $fewest) {
                    $useful += $own;
                }
            }
        }

        return [$fewest, $useful];
    }

    /** @return list<list<int>> */
    private static function windows(): array
    {
        if (self::$windows !== null) {
            return self::$windows;
        }
        $value = static fn (int $from, int $to): int => array_sum(array_map(JokerMelds::ladderValue(...), range($from, $to)));
        $windows = [];
        $short = [];
        for ($from = 1; $from <= 12; $from++) {
            for ($to = $from + 2; $to <= 14; $to++) {
                if ($value($from, $to) >= 40) {
                    $windows[] = range($from, $to);
                    break;
                }
                if ($to - $from <= 3) {
                    $short[] = [$from, $to];
                }
            }
        }
        foreach ($short as [$a, $b]) {
            foreach ($short as [$c, $d]) {
                if ($c > $b && !($a === 1 && $d === 14) && $value($a, $b) + $value($c, $d) >= 40) {
                    $windows[] = [...range($a, $b), ...range($c, $d)];
                }
            }
        }

        return self::$windows = $windows;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function discard(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $player = $state['turn'];
        $hand = $state['hands'][$player];
        $choices = array_values(array_unique(array_filter($hand, static fn (string $card): bool => !Jokeren::isLocked($state, $card))));
        $plain = JokerMelds::naturals($choices);
        if ($plain === []) {
            return ['type' => 'discard', 'card' => $choices[0]];
        }
        if ($sloppy || $level <= 2) {
            return ['type' => 'discard', 'card' => $rng->pick($plain)];
        }

        $opened = $state['opened'][$player];
        $suited = !$opened && Jokeren::requirement($state) === 'suit40';
        $useful = $suited ? $this->target($hand)[1] : [];
        $made = array_flip(array_merge([], ...$this->cover($hand)['groups']));
        $others = $state['opened'];
        unset($others[$player]);
        $danger = in_array(true, $others, true);
        $weight = $this->nearEnd($state) ? 0.9 : ($danger ? 0.45 : 0.2);

        $best = $plain[0];
        $lowest = INF;
        foreach ($plain as $card) {
            $keep = -$weight * JokerMelds::handValue($card);
            if (isset($made[$card])) {
                $keep += 15;
            }
            if (isset($useful[$card]) && $level >= 4) {
                $keep += 14;
            }
            $keep += $this->company($hand, $card) * ($suited && !isset($useful[$card]) ? 0.5 : 1);
            if (count(array_keys($hand, $card, true)) > 1) {
                $keep -= 6;
            }
            if ($danger && $level >= 6) {
                foreach ($state['melds'] as $meld) {
                    if (JokerMelds::add($meld, [$card]) !== null || JokerMelds::swap($meld, $card) !== null) {
                        $keep += 7;
                        break;
                    }
                }
            }
            $keep += $rng->int(0, 100) / 100;
            if ($keep < $lowest) {
                [$best, $lowest] = [$card, $keep];
            }
        }

        return ['type' => 'discard', 'card' => $best];
    }

    /**
     * Hoeveel buren een kaart in de hand heeft: naaste in dezelfde kleur, of dezelfde rang.
     *
     * @param list<string> $hand
     */
    private function company(array $hand, string $card): float
    {
        $order = array_flip(JokerMelds::RANKS);
        $score = 0.0;
        foreach (array_unique($hand) as $other) {
            if ($other === $card || $other === JokerMelds::JOKER) {
                continue;
            }
            if ($other[0] === $card[0]) {
                $gap = abs($order[$card[1]] - $order[$other[1]]);
                // De aas ligt ook naast de twee.
                $gap = $card[1] === 'A' || $other[1] === 'A' ? min($gap, 13 - $gap) : $gap;
                $score += [1 => 4.0, 2 => 2.5][$gap] ?? 0;
            } elseif ($other[1] === $card[1]) {
                $score += 3;
            }
        }

        return min($score, 9);
    }
}
