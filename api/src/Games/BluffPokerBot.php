<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Blufpoker. Een bot gebruikt alleen wat hij mag zien: open stenen, stenen die hij zelf
 * gezien heeft, de meldingen en wat er bij controles uitkwam.
 *
 * De kern is `honestChance()`: hoe waarschijnlijk is een melding, gegeven de vorige melding en de
 * open stenen? Wie niets hogers heeft moet bluffen, en doet dat meestal met een kleine verhoging.
 */
final class BluffPokerBot
{
    /** @var array<int, list<list<int>>> aantal stenen naar alle worpen */
    private static array $outcomes = [];

    /** @var array<int, float> */
    private static array $beat = [];

    public function __construct(private readonly BluffPoker $game)
    {
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function move(array $state, int $level, Rng $rng): array
    {
        $sloppy = $level <= 2 || BotErrors::happens($level, $rng);

        return match ($state['phase']) {
            'respond' => ['type' => $this->believes($state, $level, $sloppy, $rng) ? 'believe' : 'bluff'],
            'poker' => ['type' => 'throw', 'dice' => $this->pokerDice($state)],
            'open' => $this->opening($state, $level, $sloppy, $rng),
            default => $this->turn($state, $level, $sloppy, $rng),
        };
    }

    /**
     * Wat de speler aan de beurt weet: per steen de waarde of null.
     *
     * @param array<string, mixed> $state
     * @return list<int|null>
     */
    private function known(array $state): array
    {
        $me = $state['turn'];

        return array_map(
            static fn (int $die, bool $open, array $knows): ?int => $open || in_array($me, $knows, true) ? $die : null,
            $state['dice'],
            $state['open'],
            $state['knows']
        );
    }

    /** @param array<string, mixed> $state */
    private function believes(array $state, int $level, bool $sloppy, Rng $rng): bool
    {
        $value = $state['value'];
        $known = $this->known($state);
        $seen = array_values(array_filter($known, static fn (?int $die): bool => $die !== null));
        if ($level > 2 && count($seen) === 3) {
            return BluffPoker::rank(BluffPoker::valueOf($seen)) >= BluffPoker::rank($value);
        }
        if ($sloppy) {
            return $rng->int(0, 1) === 1;
        }
        if ($level <= 5) {
            // Let alleen op hoe vaak je zoiets gooit.
            $chance = $this->atLeast($value, []);

            return $rng->int(1, 100) <= (int) round(100 * min(0.95, $chance * 2));
        }

        $announcer = $state['announcer'];
        $rate = $level >= 9 ? (2 * $state['bluffed'][$announcer] + 2) / ($state['shown'][$announcer] + 2) : 1.0;
        $honest = $this->honestChance($value, $state['previous'], $seen, $state['blind'], $rate);

        // Bluf roepen kost een punt als de melding klopt, geloven als je er daarna niet overheen komt.
        // Met wat toeval, anders weet een goede tegenstander precies welke bluf erdoor komt.
        return $rng->int(1, 1000) <= 1000 * self::believeChance($honest, $this->trouble($value));
    }

    /** @return list<list<int>> */
    private static function outcomes(int $count): array
    {
        if (!isset(self::$outcomes[$count])) {
            $all = [[]];
            for ($i = 0; $i < $count; $i++) {
                $next = [];
                foreach ($all as $dice) {
                    for ($die = 1; $die <= 6; $die++) {
                        $next[] = [...$dice, $die];
                    }
                }
                $all = $next;
            }
            self::$outcomes[$count] = $all;
        }

        return self::$outcomes[$count];
    }

    /**
     * De kans dat de stenen minstens deze waarde zijn als de onbekende stenen willekeurig zijn.
     *
     * @param list<int> $seen
     */
    private function atLeast(int $value, array $seen): float
    {
        $outcomes = self::outcomes(3 - count($seen));
        $good = 0;
        foreach ($outcomes as $dice) {
            $good += BluffPoker::rank(BluffPoker::valueOf([...$seen, ...$dice])) >= BluffPoker::rank($value) ? 1 : 0;
        }

        return $good / count($outcomes);
    }

    /**
     * Hoe waarschijnlijk is het dat deze melding klopt?
     *
     * @param list<int> $seen open stenen en stenen die je zelf kent
     */
    public function honestChance(int $value, ?int $previous, array $seen, bool $blind, float $bluffRate): float
    {
        $target = BluffPoker::rank($value);
        $floor = $previous === null ? 0 : BluffPoker::rank($previous);
        $equal = $higher = $between = $lower = 0;
        foreach (self::outcomes(3 - count($seen)) as $dice) {
            $rank = BluffPoker::rank(BluffPoker::valueOf([...$seen, ...$dice]));
            if ($rank === $target) {
                $equal++;
            } elseif ($rank > $target) {
                $higher++;
            } elseif ($rank > $floor) {
                $between++;
            } else {
                $lower++;
            }
        }
        if ($blind) {
            // Niemand keek; de vorige melding maakt een hoge waarde wel waarschijnlijker.
            $good = 2 * ($equal + $higher);
            $all = $good + 2 * $between + $lower;

            return $all === 0 ? 0.0 : $good / $all;
        }

        $total = 0.0;
        $weight = 1.0;
        $mine = 0.0;
        foreach (BluffPoker::announcements($previous, $seen) as $option) {
            if ($option === $value) {
                $mine = $weight;
            }
            $total += $weight;
            $weight *= 0.85;
        }
        $pick = $total > 0 ? $mine / $total : 1.0;
        // Wie de beker krijgt mag opnieuw gooien, dus iets hogers hebben komt vaker voor dan bij een
        // enkele worp.
        $luck = $previous === null ? 1.0 : 2.5;
        $true = $luck * ($equal * 0.8 + $higher * 0.05);
        $false = $bluffRate * ($lower + 0.2 * $luck * $between) * $pick;

        return $true + $false <= 0.0 ? 0.0 : $true / ($true + $false);
    }

    /** Hoe groot is de kans dat je een punt krijgt als je deze melding gelooft en verder moet? */
    private function trouble(int $value): float
    {
        if (BluffPoker::isPoker($value)) {
            // Drie worpen om zelf een poker te halen die niet lager is.
            return 1.0 - 0.14 * (7 - intdiv($value, 111)) / 6;
        }

        // Gemeten in zelfgespeelde spellen: tot 650 loopt het meestal goed af, daarboven niet meer.
        return 0.05 + 0.5 * (1.0 - $this->beatChance($value));
    }

    private static function believeChance(float $honest, float $trouble): float
    {
        return 1 / (1 + exp(-8 * ($honest - $trouble)));
    }

    /** De kans om met de beste herkansing boven een waarde te komen, als de stenen die waarde zijn. */
    private function beatChance(int $value): float
    {
        return self::$beat[$value] ??= $this->bestThrow([intdiv($value, 100), intdiv($value, 10) % 10, $value % 10], $value, [0, 1, 2])[1];
    }

    /**
     * Welke stenen kun je het best opnieuw gooien om boven een waarde te komen?
     *
     * @param list<int> $dice
     * @param list<int> $allowed
     * @return array{list<int>, float}
     */
    private function bestThrow(array $dice, int $above, array $allowed): array
    {
        $best = [$allowed, -1.0];
        for ($mask = 1; $mask < 8; $mask++) {
            $throw = array_values(array_filter([0, 1, 2], static fn (int $i): bool => ($mask >> $i & 1) === 1));
            if (array_diff($throw, $allowed) !== []) {
                continue;
            }
            $keep = array_values(array_diff_key($dice, array_flip($throw)));
            $outcomes = self::outcomes(count($throw));
            $good = 0;
            foreach ($outcomes as $thrown) {
                $good += BluffPoker::rank(BluffPoker::valueOf([...$keep, ...$thrown])) > BluffPoker::rank($above) ? 1 : 0;
            }
            $chance = $good / count($outcomes);
            if ($chance > $best[1]) {
                $best = [$throw, $chance];
            }
        }

        return $best;
    }

    /**
     * Bewaar het hoogste paar; anders de hoogste steen.
     *
     * @param array<string, mixed> $state
     * @return list<int>
     */
    private function pokerDice(array $state): array
    {
        if ($state['throws'] === 0) {
            return [0, 1, 2];
        }
        $target = intdiv($state['value'], 111);
        $best = [0, 0];
        foreach (array_count_values($state['dice']) as $die => $count) {
            // Een steen onder de gemelde poker heeft geen zin.
            if ($die >= $target && [$count, $die] > $best) {
                $best = [$count, $die];
            }
        }
        $throw = array_values(array_filter([0, 1, 2], static fn (int $i): bool => $state['dice'][$i] !== $best[1]));

        return $throw === [] ? [0, 1, 2] : $throw;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function opening(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $all = ['type' => 'throw', 'dice' => [0, 1, 2]];
        if ($state['throws'] === 0) {
            return $all;
        }
        $known = $this->known($state);
        if (in_array(null, $known, true)) {
            return $this->announce($state, $known, $level, $sloppy, $rng);
        }
        // Gooi nog eens als het laag is, maar nooit blind.
        if ($state['throws'] === 1 && BluffPoker::rank(BluffPoker::valueOf($known)) < ($sloppy ? 400 : 531)) {
            return $all;
        }

        return $this->announce($state, $known, $level, $sloppy, $rng);
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function turn(array $state, int $level, bool $sloppy, Rng $rng): array
    {
        $known = $this->known($state);
        if (!$state['looked']) {
            // Zwakke bots geven de beker soms blind door.
            if ($sloppy && $rng->int(1, 100) <= 30) {
                return $this->announce($state, $known, $level, $sloppy, $rng);
            }

            return ['type' => 'look'];
        }
        $throwable = $this->game->throwable($state);
        if ($throwable !== [] && BluffPoker::rank(BluffPoker::valueOf($known)) <= BluffPoker::rank($state['value'])) {
            $throw = $sloppy ? [$rng->pick($throwable)] : $this->bestThrow($known, $state['value'], $throwable)[0];
            if ($state['settings']['rethrow'] === 'one-by-one') {
                $throw = [$throw[0]];
            }

            return ['type' => 'throw', 'dice' => $throw];
        }

        return $this->announce($state, $known, $level, $sloppy, $rng);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<int|null> $known
     * @return array<string, mixed>
     */
    private function announce(array $state, array $known, int $level, bool $sloppy, Rng $rng): array
    {
        // Past er niets bij de open stenen, dan blijft alleen een doorzichtige bluf over.
        $options = BluffPoker::announcements($state['value'], $this->game->openDice($state))
            ?: BluffPoker::announcements($state['value'], []);
        $complete = !in_array(null, $known, true);
        $real = $complete ? BluffPoker::valueOf($known) : 0;
        $honest = $complete && in_array($real, $options, true);
        if ($level >= 9 && !$sloppy && $complete) {
            return $this->bestAnnouncement($state, $known, $real, $rng);
        }
        $bluff = $sloppy ? 30 : ($level >= 6 ? 15 : 5);
        if ($honest && $rng->int(1, 100) > $bluff) {
            return ['type' => 'announce', 'value' => $real, 'open' => []];
        }
        // Een kleine verhoging valt het minst op.
        $above = array_values(array_filter($options, static fn (int $value): bool => !$honest || BluffPoker::rank($value) > BluffPoker::rank($real)));
        $above = $above === [] ? $options : $above;

        return ['type' => 'announce', 'value' => $above[$rng->int(0, min($sloppy ? 14 : 4, count($above) - 1))], 'open' => []];
    }

    /**
     * Weegt per melding (en per keuze van open stenen) de kans dat de ander bluf roept.
     *
     * @param array<string, mixed> $state
     * @param list<int> $known
     * @return array<string, mixed>
     */
    private function bestAnnouncement(array $state, array $known, int $real, Rng $rng): array
    {
        $best = ['type' => 'announce', 'value' => BluffPoker::announcements($state['value'], [])[0], 'open' => []];
        $bestScore = -INF;
        for ($mask = 0; $mask < 8; $mask++) {
            $new = array_values(array_filter([0, 1, 2], static fn (int $i): bool => ($mask >> $i & 1) === 1 && !$state['open'][$i]));
            if (count($new) !== substr_count(decbin($mask), '1')) {
                continue;
            }
            $open = [];
            foreach ($known as $i => $die) {
                if ($state['open'][$i] || in_array($i, $new, true)) {
                    $open[] = $die;
                }
            }
            $options = BluffPoker::announcements($state['value'], $open);
            // De eerste meldingen, plus de waarheid.
            $candidates = array_slice($options, 0, 12);
            if (in_array($real, $options, true)) {
                $candidates[] = $real;
            }
            foreach (array_unique($candidates) as $value) {
                $honest = $this->honestChance($value, $state['value'], $open, false, 1.0);
                $trouble = $this->trouble($value);
                // De ander gelooft het als de kans dat het klopt groter is dan de moeite erna.
                // Niet iedereen rekent zo: de helft let alleen op hoe zeldzaam de worp is.
                $naive = min(0.95, 2 * $this->atLeast($value, []));
                $called = 1 - 0.5 * self::believeChance($honest, $trouble) - 0.5 * $naive;
                $true = BluffPoker::rank($real) >= BluffPoker::rank($value);
                $score = $called * ($true ? 1 : -1) + (1 - $called) * 0.6 * $trouble + $rng->int(0, 100) / 400;
                if ($score > $bestScore) {
                    [$best, $bestScore] = [['type' => 'announce', 'value' => $value, 'open' => $new], $score];
                }
            }
        }

        return $best;
    }
}
