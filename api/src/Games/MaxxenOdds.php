<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De kansrekening van de bots van Maxxen: hoe groot is de kans dat je de laagste van de ronde wordt
 * als je nu stopt, en hoe groot als je nog eens gooit?
 *
 * Aanname: wie na jou komt gooit door tot die boven de laagste score zit of niet meer mag. Een gelijke
 * laagste score telt voor de helft, want dan volgt een beslissing.
 */
final class MaxxenOdds
{
    /** @var array<int, int> score naar aantal van de 36 worpen */
    private static array $chances = [];

    /** @return array<int, int> alle 21 worpen van laag naar hoog */
    public static function chances(): array
    {
        if (self::$chances === []) {
            for ($a = 1; $a <= 6; $a++) {
                for ($b = 1; $b <= 6; $b++) {
                    $score = Maxxen::score($a, $b);
                    self::$chances[$score] = (self::$chances[$score] ?? 0) + 1;
                }
            }
            ksort(self::$chances);
        }

        return self::$chances;
    }

    /** @param array<string, mixed> $state */
    public static function shouldStop(array $state, int $score): bool
    {
        $player = $state['order'][$state['at']];
        $others = array_values(array_filter(
            array_map(static fn (int $p): ?int => $p === $player ? null : $state['scores'][$p], $state['order']),
            static fn (?int $other): bool => $other !== null
        ));
        $lowest = $others === [] ? null : min($others);
        $coming = count($state['order']) - 1 - $state['at'];
        // De beginner bepaalt het aantal worpen voor de rest.
        $starter = $state['at'] === 0 && !$state['tie'];

        return self::stopping($score, $lowest, $coming, $starter ? $state['throws'][$player] : $state['limit'])
            <= self::throwing($lowest, $coming, $state['throws'][$player], $state['limit'], $starter);
    }

    /** De kans om de laagste te worden als je stopt met deze score. */
    public static function stopping(int $score, ?int $lowest, int $coming, int $limit): float
    {
        if ($lowest !== null && $score > $lowest) {
            return 0.0;
        }

        return ($lowest === $score ? 0.5 : 1.0) * self::staysLowest($score, $coming, $limit);
    }

    /** De kans om de laagste te worden als je nog eens gooit en daarna steeds de beste keuze maakt. */
    private static function throwing(?int $lowest, int $coming, int $throws, int $limit, bool $starter): float
    {
        $risk = 0.0;
        $throws++;
        $again = $throws < $limit ? self::throwing($lowest, $coming, $throws, $limit, $starter) : 1.0;
        foreach (self::chances() as $score => $count) {
            $risk += $count / 36 * min($again, self::stopping($score, $lowest, $coming, $starter ? $throws : $limit));
        }

        return $risk;
    }

    /** De kans dat niemand van wie nog komt onder deze score eindigt; gelijk telt voor de helft. */
    private static function staysLowest(int $score, int $coming, int $limit): float
    {
        $equal = $lower = 0;
        foreach (self::chances() as $other => $count) {
            $equal += $other === $score ? $count : 0;
            $lower += $other < $score ? $count : 0;
        }
        $notHigher = ($equal + $lower) / 36;
        // De hele beurt niet boven de score, en de laatste worp is dan gelijk.
        $endsEqual = $notHigher ** ($limit - 1) * $equal / 36;
        $endsHigher = 1 - $notHigher ** $limit;

        return ($endsHigher + 0.5 * $endsEqual) ** $coming;
    }
}
