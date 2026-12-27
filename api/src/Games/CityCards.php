<?php

declare(strict_types=1);

namespace Dg\Games;

/** De gebouwen van Stad en Kroon: eigen verdeling en namen. Een kaart is de sleutel van het gebouw. */
final class CityCards
{
    /** Per gebouw: kleur, prijs en hoe vaak het in de stapel zit. */
    public const ALL = [
        'landgoed' => ['yellow', 3, 5],
        'slot' => ['yellow', 4, 4],
        'residentie' => ['yellow', 5, 3],
        'kapel' => ['blue', 1, 3],
        'abdij' => ['blue', 2, 3],
        'priorij' => ['blue', 3, 3],
        'basiliek' => ['blue', 5, 2],
        'herberg' => ['green', 1, 5],
        'markthal' => ['green', 2, 4],
        'bakkerij' => ['green', 2, 3],
        'weverij' => ['green', 3, 3],
        'werf' => ['green', 4, 3],
        'gildehuis' => ['green', 5, 2],
        'wachthuis' => ['red', 1, 3],
        'gevang' => ['red', 2, 3],
        'arsenaal' => ['red', 3, 3],
        'burcht' => ['red', 5, 2],
        'sterrenwacht' => ['purple', 5, 1],
        'boekenzaal' => ['purple', 6, 1],
        'werkplaats' => ['purple', 5, 1],
        'pandjeshuis' => ['purple', 5, 1],
        'vesting' => ['purple', 3, 1],
        'doolhof' => ['purple', 2, 1],
        'schatkamer' => ['purple', 5, 1],
        'stadspoort' => ['purple', 6, 1],
    ];

    public static function color(string $card): string
    {
        return self::ALL[$card][0];
    }

    public static function price(string $card): int
    {
        return self::ALL[$card][1];
    }

    /** @return list<string> */
    public static function deck(bool $purple): array
    {
        $deck = [];
        foreach (self::ALL as $card => [$color, , $count]) {
            if ($purple || $color !== 'purple') {
                array_push($deck, ...array_fill(0, $count, $card));
            }
        }

        return $deck;
    }

    /**
     * De punten van een stad.
     *
     * @param list<string> $city
     * @param bool $first had als eerste een volle stad
     * @return array{buildings: int, colors: int, complete: int, treasury: int, total: int}
     */
    public static function points(array $city, int $gold, int $size, bool $first): array
    {
        $buildings = array_sum(array_map(self::price(...), $city)) + (in_array('stadspoort', $city, true) ? 2 : 0);
        // Het doolhof telt als een kleur naar keuze.
        $colors = count(array_unique(array_map(self::color(...), array_diff($city, ['doolhof'])))) + (in_array('doolhof', $city, true) ? 1 : 0);
        $points = [
            'buildings' => $buildings,
            'colors' => $colors >= 5 ? 3 : 0,
            'complete' => count($city) >= $size ? ($first ? 4 : 2) : 0,
            'treasury' => in_array('schatkamer', $city, true) ? $gold : 0,
        ];

        return [...$points, 'total' => array_sum($points)];
    }
}
