<?php

declare(strict_types=1);

namespace Dg\Games;

/** De 45 opdrachten van Pandatuin (eigen verdeling): drie soorten van elk vijftien kaarten. */
final class PandaGoals
{
    public const KINDS = ['plots', 'garden', 'panda'];

    /** Vormen als stappen vanaf een beginplek; de kleuren horen bij de plekken in dezelfde volgorde. */
    private const SHAPES = [
        'triangle' => [[0, 0], [1, 0], [0, 1]],
        'line' => [[0, 0], [1, 0], [2, 0]],
        'curve' => [[0, 0], [1, 0], [1, 1]],
        'diamond' => [[0, 0], [1, 0], [0, 1], [1, 1]],
    ];

    /** @var array<string, array<string, mixed>>|null */
    private static ?array $all = null;

    /** @var array<string, list<list<string>>> */
    private static array $placements = [];

    /**
     * Alle opdrachten op naam.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function all(): array
    {
        if (self::$all !== null) {
            return self::$all;
        }
        $all = [];
        foreach (PandaMap::COLORS as $i => $color) {
            foreach (['triangle', 'line', 'curve', 'diamond'] as $shape) {
                $all["plots-$shape-$color"] = [
                    'kind' => 'plots', 'shape' => $shape, 'points' => 3 + $i + ($shape === 'diamond' ? 1 : 0),
                    'colors' => array_fill(0, count(self::SHAPES[$shape]), $color),
                ];
            }
        }
        foreach ([['green', 'yellow', 4], ['green', 'pink', 5], ['yellow', 'pink', 6]] as [$a, $b, $points]) {
            $all["plots-diamond-$a-$b"] = ['kind' => 'plots', 'shape' => 'diamond', 'points' => $points, 'colors' => [$a, $a, $b, $b]];
        }
        foreach (PandaMap::COLORS as $i => $color) {
            foreach ([null, ...PandaMap::IMPROVEMENTS] as $improvement) {
                $all["garden-$color-" . ($improvement ?? 'none')] = [
                    'kind' => 'garden', 'color' => $color, 'height' => 4, 'count' => 1, 'improvement' => $improvement, 'points' => 5 + $i,
                ];
            }
            $all["garden-$color-many"] = ['kind' => 'garden', 'color' => $color, 'height' => 3, 'count' => 4 - $i, 'improvement' => 'any', 'points' => 9 - $i];
        }
        foreach ([['green', 5, 2], ['yellow', 4, 3], ['pink', 3, 4]] as [$color, $cards, $points]) {
            for ($i = 1; $i <= $cards; $i++) {
                $all["panda-$color-$i"] = ['kind' => 'panda', 'eats' => [$color => 2], 'points' => $points];
            }
        }
        for ($i = 1; $i <= 3; $i++) {
            $all["panda-all-$i"] = ['kind' => 'panda', 'eats' => ['green' => 1, 'yellow' => 1, 'pink' => 1], 'points' => 5];
        }

        return self::$all = $all;
    }

    public static function points(string $goal): int
    {
        return self::all()[$goal]['points'];
    }

    public static function kind(string $goal): string
    {
        return self::all()[$goal]['kind'];
    }

    /**
     * De plekken van een vorm vanaf een beginplek, in alle zes standen (draaien mag, spiegelen niet).
     *
     * @return list<list<string>>
     */
    public static function placements(string $shape, string $start): array
    {
        if (!isset(self::$placements["$shape $start"])) {
            $cells = self::SHAPES[$shape];
            for ($i = 0; $i < 6; $i++) {
                self::$placements["$shape $start"][] = array_map(static fn (array $cell): string => PandaMap::shift($start, $cell), $cells);
                // Een zesde slag: (q, r) wordt (-r, q + r).
                $cells = array_map(static fn (array $cell): array => [-$cell[1], $cell[0] + $cell[1]], $cells);
            }
        }

        return self::$placements["$shape $start"];
    }

    /**
     * Is de opdracht nu gehaald?
     *
     * @param array<string, int> $eaten bamboe van deze speler per kleur
     */
    public static function reached(string $goal, PandaMap $map, array $eaten): bool
    {
        $goal = self::all()[$goal];
        if ($goal['kind'] === 'panda') {
            foreach ($goal['eats'] as $color => $count) {
                if ($eaten[$color] < $count) {
                    return false;
                }
            }

            return true;
        }
        if ($goal['kind'] === 'garden') {
            $fits = array_filter($map->plots, static fn (array $plot): bool => $plot['color'] === $goal['color'] && $plot['bamboo'] === $goal['height']
                && ($goal['improvement'] === 'any' || $plot['improvement'] === $goal['improvement']));

            return count($fits) >= $goal['count'] && isset($fits[$map->gardener]);
        }
        foreach (array_keys($map->plots) as $start) {
            foreach (self::placements($goal['shape'], (string) $start) as $spots) {
                foreach ($spots as $i => $spot) {
                    if (($map->plots[$spot]['color'] ?? null) !== $goal['colors'][$i] || !$map->irrigated($spot)) {
                        continue 2;
                    }
                }

                return true;
            }
        }

        return false;
    }
}
