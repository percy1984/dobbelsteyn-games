<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Zesde kaart. Ze kennen alleen hun eigen hand, de rijen en de kaarten die al gespeeld zijn.
 *
 * Niveau 1-2: willekeurig. 3-5: de kaart die het dichtst achter een rij past die nog niet vol is. 6-8:
 * rekent ook uit hoe waarschijnlijk het is dat anderen er nog tussen komen. 9-10: deelt de onbekende
 * kaarten een aantal keer willekeurig uit en speelt de rest van de ronde na. Daarbovenop geldt de gedeelde
 * foutkans.
 */
final class SixthCardBot
{
    /** @var array<int, int> hoe vaak een niveau de rest van de ronde naspeelt */
    private const SAMPLES = [9 => 10, 10 => 40];

    /**
     * @param non-empty-list<int> $hand
     * @param list<list<int>> $rows
     * @param list<int> $unseen kaarten die deze speler nog niet gezien heeft
     */
    public function card(array $hand, array $rows, array $unseen, int $others, int $level, Rng $rng): int
    {
        $level = max(1, min(10, $level));
        if ($level <= 2 || count($hand) === 1 || BotErrors::happens($level, $rng)) {
            return $rng->pick($hand);
        }

        $costs = [];
        foreach ($hand as $card) {
            $costs[$card] = $level <= 5 ? self::gapCost($rows, $card) : self::expectedCost($rows, $card, $unseen, $others);
        }
        if (isset(self::SAMPLES[$level])) {
            $costs = $this->simulate($hand, $rows, $unseen, $others, self::SAMPLES[$level], $costs, $rng);
        }

        return array_keys($costs, min($costs), true)[0];
    }

    /**
     * Welke rij de bot pakt als zijn kaart te laag is.
     *
     * @param list<list<int>> $rows
     * @param non-empty-list<int> $queue de onthulde kaarten van laag naar hoog, met die van de bot vooraan
     */
    public function row(array $rows, array $queue, int $level, Rng $rng): int
    {
        if (BotErrors::happens($level, $rng)) {
            return $rng->int(0, count($rows) - 1);
        }
        $costs = [];
        foreach ($rows as $i => $row) {
            $costs[$i] = (float) SixthCard::sum($row);
            if ($level >= 7) {
                // Bij ongeveer gelijke rijen: liefst een waarna de anderen meer punten pakken.
                $next = $rows;
                $next[$i] = [$queue[0]];
                $costs[$i] -= 0.2 * array_sum(self::play($next, array_slice($queue, 1)));
            }
        }

        return array_keys($costs, min($costs), true)[0];
    }

    /** @param list<list<int>> $rows */
    private static function gapCost(array $rows, int $card): float
    {
        $row = SixthCard::rowFor($rows, $card);
        if ($row === null) {
            return self::cheapest($rows);
        }
        $cards = $rows[$row];

        return count($cards) === SixthCard::ROW_LENGTH ? SixthCard::sum($cards) : ($card - $cards[count($cards) - 1]) / 104;
    }

    /**
     * @param list<list<int>> $rows
     * @param list<int> $unseen
     */
    private static function expectedCost(array $rows, int $card, array $unseen, int $others): float
    {
        $row = SixthCard::rowFor($rows, $card);
        if ($row === null) {
            return self::cheapest($rows);
        }
        $cards = $rows[$row];
        $last = $cards[count($cards) - 1];
        $between = count(array_filter($unseen, static fn (int $c): bool => $c > $last && $c < $card));
        $chance = $unseen === [] ? 0.0 : $between / count($unseen);

        // De kans dat er zoveel kaarten tussen komen dat deze de zesde wordt (binomiaal).
        $free = SixthCard::ROW_LENGTH - count($cards);
        $safe = 0.0;
        $ways = 1.0;
        for ($k = 0; $k < min($free, $others + 1); $k++) {
            $safe += $ways * $chance ** $k * (1 - $chance) ** ($others - $k);
            $ways = $ways * ($others - $k) / ($k + 1);
        }

        // De extra punten zijn de kaarten die er dan nog bij gekomen zijn; een klein verschil in ruimte geeft de doorslag.
        return (1 - $safe) * (SixthCard::sum($cards) + 1.6 * $free) + $between / 1000;
    }

    /**
     * Speelt de rest van de ronde na, voor elke kaart waarmee de bot nu kan beginnen.
     *
     * @param non-empty-list<int> $hand
     * @param list<list<int>> $rows
     * @param list<int> $unseen
     * @param array<int, float> $estimate de rekenkundige schatting per kaart, voor als de proefrondes weinig verschillen
     * @return array<int, float> gemiddelde strafpunten per kaart
     */
    private function simulate(array $hand, array $rows, array $unseen, int $others, int $samples, array $estimate, Rng $rng): array
    {
        $costs = array_map(static fn (float $cost): float => 0.25 * $cost, $estimate);
        $size = count($hand);
        for ($s = 0; $s < $samples; $s++) {
            // Dezelfde verdeling voor elke eigen kaart, zodat het verschil eerlijk is.
            $deck = $rng->shuffle($unseen);
            $turns = array_fill(0, $size, []);
            for ($i = 0; $i < $others; $i++) {
                $other = array_slice($deck, $i * $size, $size);
                // Nu kiest de ander verstandig; hoe hij daarna speelt, is een gok.
                $first = self::closest($rows, $other);
                $turns[0][] = $first;
                foreach (array_values(array_diff($other, [$first])) as $turn => $card) {
                    $turns[$turn + 1][] = $card;
                }
            }
            foreach ($hand as $card) {
                $costs[$card] += self::playRound($card, $hand, $rows, $turns) / $samples;
            }
        }

        return $costs;
    }

    /**
     * De strafpunten van de bot als hij nu `$card` speelt en daarna steeds de kleinste sprong kiest.
     *
     * @param list<int> $hand
     * @param list<list<int>> $rows
     * @param list<list<int>> $turns de kaarten van de anderen, per beurt
     */
    private static function playRound(int $card, array $hand, array $rows, array $turns): int
    {
        $points = 0;
        foreach ($turns as $turn => $queue) {
            if ($turn > 0) {
                $card = self::closest($rows, $hand);
            }
            $hand = array_values(array_diff($hand, [$card]));
            $queue[] = $card;
            sort($queue);
            $points += self::play($rows, $queue)[$card] ?? 0;
        }

        return $points;
    }

    /**
     * @param list<list<int>> $rows
     * @param non-empty-list<int> $hand
     */
    private static function closest(array $rows, array $hand): int
    {
        $best = $hand[0];
        $lowest = INF;
        foreach ($hand as $card) {
            $cost = self::gapCost($rows, $card);
            if ($cost < $lowest) {
                $lowest = $cost;
                $best = $card;
            }
        }

        return $best;
    }

    /**
     * Legt kaarten van laag naar hoog aan; wie te laag is, pakt de goedkoopste rij.
     *
     * @param list<list<int>> $rows worden bijgewerkt
     * @param list<int> $queue
     * @return array<int, int> gepakte punten per kaart
     */
    private static function play(array &$rows, array $queue): array
    {
        $taken = [];
        foreach ($queue as $card) {
            $row = SixthCard::rowFor($rows, $card);
            if ($row === null) {
                $sums = array_map(SixthCard::sum(...), $rows);
                $row = (int) array_search(min($sums), $sums, true);
                $taken[$card] = $sums[$row];
                $rows[$row] = [$card];
            } elseif (count($rows[$row]) === SixthCard::ROW_LENGTH) {
                $taken[$card] = SixthCard::sum($rows[$row]);
                $rows[$row] = [$card];
            } else {
                $rows[$row][] = $card;
            }
        }

        return $taken;
    }

    /** @param list<list<int>> $rows */
    private static function cheapest(array $rows): float
    {
        return (float) min(array_map(SixthCard::sum(...), $rows));
    }
}
