<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Pandatuin. Ze krijgen alleen de kijk van hun eigen plaats (`PandaGarden::view()`). Een zet is
 * zo goed als hij de eigen opdrachten dichterbij brengt: elke stap die nog nodig is maakt een opdracht
 * minder waard.
 */
final class PandaBot
{
    /** Vanaf dit niveau werkt de bot aan een opdracht. */
    private const PLANS = 3;
    /** Vanaf dit niveau telt de bot al zijn opdrachten mee. */
    private const WEIGHS_ALL = 6;
    /** Vanaf dit niveau kijkt de bot ook naar de actie erna. */
    private const LOOKS_AHEAD = 9;
    /** Wat een opdracht waard blijft per stap die nog nodig is. */
    private const DECAY = 0.62;
    private const FIRST_ACTIONS = 6;

    private readonly int $level;
    private PandaMap $map;
    /** @var array<string, mixed> */
    private array $view;
    /** @var array<string, int> */
    private array $eaten;
    /** @var list<string> */
    private array $goals;

    public function __construct(int $level)
    {
        $this->level = max(1, min(10, $level));
    }

    /**
     * @param array<string, mixed> $view
     * @return array<string, mixed>
     */
    public function move(array $view, int $seat, Rng $rng): array
    {
        foreach ($view['hand'] as $goal) {
            if ($goal['reached'] && $view['turn']['need'] === null) {
                return ['type' => 'complete', 'goal' => $goal['goal']];
            }
        }
        $plots = [];
        foreach ($view['plots'] as $plot) {
            $plots[$plot['at']] = ['color' => $plot['color'], 'bamboo' => $plot['bamboo'], 'improvement' => $plot['improvement'], 'wet' => $plot['wet']];
        }
        $me = $view['players'][array_search($seat, array_column($view['players'], 'seat'), true)];
        $this->map = new PandaMap($plots, $view['channels'], $view['gardener'], $view['panda'], $view['stock']['bamboo']);
        $this->view = $view;
        $this->eaten = $me['eaten'];
        $this->goals = array_column($view['hand'], 'goal');

        $random = $this->level < self::PLANS || BotErrors::happens($this->level, $rng);
        $options = $view['options'];
        switch ($view['turn']['need']) {
            case 'choice':
                return ['type' => 'choice', 'weather' => $random ? $rng->pick($options['weather']) : $this->chooseWeather($options['weather'])];
            case 'clouds':
                $left = array_keys(array_filter($view['stock']['improvements']));

                return ['type' => 'clouds', 'improvement' => $random ? $rng->pick($left) : $this->chooseImprovement($left)];
            case 'rain':
                return ['type' => 'rain', 'to' => $random ? $rng->pick($options['rain']) : $this->bestRain($options['rain'])[0]];
            case 'storm':
                return ['type' => 'storm', 'to' => $random ? $rng->pick($options['storm']) : $this->bestPanda($options['storm'])[0]];
            case 'place':
                return $random ? ['type' => 'place', 'plot' => $rng->int(0, count($options['drawn']) - 1), 'to' => $rng->pick($options['spots'])] : $this->placePlot($options);
        }
        $free = $this->freeMove($me, $options, $random, $rng);
        if ($free !== null) {
            return $free;
        }
        if ($options['actions'] === []) {
            return ['type' => 'endTurn'];
        }

        return $random ? $this->randomAction($options, $rng) : $this->action($options, $rng);
    }

    /**
     * Een kanaal of verbetering uit de eigen voorraad, als dat iets oplevert. Het kost geen actie.
     *
     * @param array<string, mixed> $me
     * @param array<string, mixed> $options
     * @return array<string, mixed>|null
     */
    private function freeMove(array $me, array $options, bool $random, Rng $rng): ?array
    {
        if ($random) {
            return $options['edges'] !== [] && $rng->int(0, 1) === 1 ? ['type' => 'dig', 'to' => $rng->pick($options['edges'])] : null;
        }
        $now = $this->value($this->map);
        [$edge, $value] = $this->bestEdge($options['edges'], $this->map);
        if ($edge !== null && $value > $now + 0.05) {
            return ['type' => 'dig', 'to' => $edge];
        }
        $best = null;
        $bestValue = $now + 0.05;
        foreach (array_keys(array_filter($me['improvements'])) as $improvement) {
            foreach ($options['improve'] as $plot) {
                $map = clone $this->map;
                $map->improve($plot, $improvement);
                $value = $this->value($map);
                if ($value > $bestValue) {
                    [$best, $bestValue] = [['type' => 'improve', 'improvement' => $improvement, 'to' => $plot], $value];
                }
            }
        }

        return $best;
    }

    /**
     * @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    private function randomAction(array $options, Rng $rng): array
    {
        $type = $rng->pick($options['actions']);

        return match ($type) {
            'gardener', 'panda' => ['type' => $type, 'to' => $rng->pick($options[$type])],
            'goal' => ['type' => 'goal', 'kind' => $rng->pick(array_keys(array_filter($this->view['stock']['goals'])))],
            default => ['type' => $type],
        };
    }

    /**
     * De beste actie. De hoogste niveaus kijken per actie ook wat daarna de beste tweede is.
     *
     * @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    private function action(array $options, Rng $rng): array
    {
        $scored = $this->scoreActions($options['actions'], $this->map, $this->eaten, $options, $rng);
        if ($this->level >= self::LOOKS_AHEAD && $this->view['turn']['left'] > 1) {
            $wind = $this->view['turn']['weather'] === 'wind' && count($this->view['turn']['used']) === 0;
            $scored = array_slice($scored, 0, self::FIRST_ACTIONS);
            foreach ($scored as $i => $entry) {
                if ($entry['map'] === null) {
                    // Wat je trekt weet je nog niet; reken met de beste andere actie op de tuin van nu.
                    $entry['map'] = $this->map;
                    $entry['eaten'] = $this->eaten;
                    $base = $this->value($this->map);
                } else {
                    $base = $entry['value'];
                }
                $next = array_values(array_filter($options['actions'], static fn (string $type): bool => $type !== $entry['move']['type'] || ($wind && $type !== 'plots')));
                $after = $this->scoreActions($next, $entry['map'], $entry['eaten'], [
                    'gardener' => $entry['map']->reach($entry['map']->gardener),
                    'panda' => $entry['map']->reach($entry['map']->panda),
                ], $rng);
                $scored[$i]['value'] += $after === [] ? 0 : max(0, $after[0]['value'] - $base);
            }
            usort($scored, static fn (array $a, array $b): int => $b['value'] <=> $a['value']);
        }

        return $scored[0]['move'];
    }

    /**
     * Alle acties met de waarde van de tuin erna, beste eerst.
     *
     * @param list<string> $types
     * @param array<string, int> $eaten
     * @param array<string, mixed> $options
     * @return list<array{move: array<string, mixed>, value: float, map: PandaMap|null, eaten: array<string, int>|null}>
     */
    private function scoreActions(array $types, PandaMap $map, array $eaten, array $options, Rng $rng): array
    {
        $now = $this->value($map, $eaten);
        $scored = [];
        foreach ($types as $type) {
            if ($type === 'gardener' || $type === 'panda') {
                foreach ($options[$type] as $to) {
                    [$after, $belly] = [clone $map, $eaten];
                    if ($type === 'gardener') {
                        $after->moveGardener($to);
                    } elseif (($color = $after->movePanda($to)) !== null) {
                        $belly[$color]++;
                    }
                    $scored[] = ['move' => ['type' => $type, 'to' => $to], 'value' => $this->value($after, $belly), 'map' => $after, 'eaten' => $belly];
                }
                continue;
            }
            $gain = match ($type) {
                'channel' => max(0.1, $this->bestEdge($map->openEdges(), $map, $eaten)[1] - $now),
                'plots' => $this->worthOfPlots($map, $eaten, $now),
                default => 0.0,
            };
            $move = ['type' => $type];
            if ($type === 'goal') {
                [$kind, $gain] = $this->bestKind($map, $eaten);
                $move['kind'] = $kind;
            }
            $scored[] = ['move' => $move, 'value' => $now + $gain, 'map' => null, 'eaten' => null];
        }
        // Bij gelijke waarde een willekeurige volgorde.
        $scored = $rng->shuffle($scored);
        usort($scored, static fn (array $a, array $b): int => $b['value'] <=> $a['value']);

        return $scored;
    }

    /**
     * @param list<string> $edges
     * @param array<string, int>|null $eaten
     * @return array{string|null, float}
     */
    private function bestEdge(array $edges, PandaMap $map, ?array $eaten = null): array
    {
        [$best, $bestValue] = [null, 0.0];
        foreach ($edges as $edge) {
            $after = clone $map;
            $after->dig($edge);
            $value = $this->value($after, $eaten);
            if ($best === null || $value > $bestValue) {
                [$best, $bestValue] = [$edge, $value];
            }
        }

        return [$best, $bestValue];
    }

    /** @param array<string, int> $eaten */
    private function worthOfPlots(PandaMap $map, array $eaten, float $now): float
    {
        $gains = [];
        foreach (PandaMap::COLORS as $color) {
            $gains[$color] = 0.0;
            foreach ($map->openSpots() as $spot) {
                $after = clone $map;
                $after->place($spot, $color, null);
                $gains[$color] = max($gains[$color], $this->value($after, $eaten) - $now);
            }
        }

        // Je kiest de beste van drie, maar weet niet welke kleuren het zijn. Een kleine tuin wil ook groeien.
        return 0.5 * max($gains) + 0.5 * array_sum($gains) / 3 + 1.2 / (1 + count($map->plots) / 4);
    }

    /**
     * De soort opdracht die gemiddeld het meeste oplevert, van de kaarten die de bot nog niet zag.
     *
     * @param array<string, int> $eaten
     * @return array{string, float}
     */
    private function bestKind(PandaMap $map, array $eaten): array
    {
        $seen = array_merge($this->goals, ...array_column($this->view['players'], 'done'));
        $unseen = array_diff(array_keys(PandaGoals::all()), $seen);
        $total = array_fill_keys(array_keys(array_filter($this->view['stock']['goals'])), 0.0);
        $cards = [];
        foreach ($unseen as $goal) {
            $kind = PandaGoals::kind($goal);
            if (isset($total[$kind])) {
                $total[$kind] += $this->worth($goal, $map, $eaten);
                $cards[$kind] = ($cards[$kind] ?? 0) + 1;
            }
        }
        foreach ($total as $kind => $sum) {
            $total[$kind] = $sum / $cards[$kind];
        }
        arsort($total);
        $kind = (string) array_key_first($total);
        // Met een volle hand opdrachten is er meer om uit te kiezen, maar ook minder tijd voor elk.
        $room = 1.15 - 0.15 * count($this->goals);

        return [$kind, $total[$kind] * $room];
    }

    /** @param list<string> $faces */
    private function chooseWeather(array $faces): string
    {
        $worth = ['sun' => 1.0, 'wind' => 0.3, 'clouds' => 0.4];
        $worth['rain'] = $this->bestRain($this->view['plots'] === [] ? [] : array_values(array_filter(
            array_keys($this->map->plots),
            fn (string $plot): bool => $this->map->irrigated($plot) && $this->map->plots[$plot]['bamboo'] < PandaMap::MAX_HEIGHT,
        )))[1];
        $worth['storm'] = $this->bestPanda(array_values(array_diff(array_map(strval(...), array_keys($this->map->plots)), [$this->map->panda])))[1];
        usort($faces, static fn (string $a, string $b): int => $worth[$b] <=> $worth[$a]);

        return $faces[0];
    }

    /**
     * @param list<string> $plots
     * @return array{string|null, float} het beste perceel en wat het oplevert
     */
    private function bestRain(array $plots): array
    {
        return $this->bestOf($plots, static function (PandaMap $map, string $plot): ?string {
            $map->grow($plot);

            return null;
        });
    }

    /**
     * @param list<string> $plots
     * @return array{string|null, float}
     */
    private function bestPanda(array $plots): array
    {
        return $this->bestOf($plots, static fn (PandaMap $map, string $plot): ?string => $map->movePanda($plot));
    }

    /**
     * @param list<string> $plots
     * @param callable(PandaMap, string): (string|null) $change
     * @return array{string|null, float}
     */
    private function bestOf(array $plots, callable $change): array
    {
        $now = $this->value($this->map);
        [$best, $bestGain] = [null, 0.0];
        foreach ($plots as $plot) {
            $after = clone $this->map;
            $eaten = $this->eaten;
            $color = $change($after, $plot);
            if ($color !== null) {
                $eaten[$color]++;
            }
            $gain = $this->value($after, $eaten) - $now;
            if ($best === null || $gain > $bestGain) {
                [$best, $bestGain] = [$plot, $gain];
            }
        }

        return [$best, $bestGain];
    }

    /** @param list<string> $left */
    private function chooseImprovement(array $left): string
    {
        $worth = ['fertilizer' => 1.0, 'watershed' => 0.9, 'enclosure' => 0.2];
        foreach ($this->goals as $goal) {
            $wanted = PandaGoals::all()[$goal]['improvement'] ?? null;
            if (isset($worth[$wanted])) {
                $worth[$wanted] += 2;
            }
        }
        usort($left, static fn (string $a, string $b): int => $worth[$b] <=> $worth[$a]);

        return $left[0];
    }

    /**
     * @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    private function placePlot(array $options): array
    {
        [$best, $bestValue] = [null, 0.0];
        foreach ($options['drawn'] as $index => $plot) {
            foreach ($options['spots'] as $spot) {
                $after = clone $this->map;
                $after->place($spot, $plot['color'], $plot['improvement']);
                // Verder even goed? Dan liever een perceel met water.
                $value = $this->value($after) + ($after->irrigated($spot) ? 0.1 : 0.0) + ($plot['improvement'] === 'fertilizer' ? 0.05 : 0.0);
                if ($best === null || $value > $bestValue) {
                    [$best, $bestValue] = [['type' => 'place', 'plot' => $index, 'to' => $spot], $value];
                }
            }
        }

        return $best;
    }

    // Wat een tuin waard is

    /** @param array<string, int>|null $eaten */
    private function value(PandaMap $map, ?array $eaten = null): float
    {
        $worth = array_map(fn (string $goal): float => $this->worth($goal, $map, $eaten ?? $this->eaten), $this->goals);
        if ($worth === []) {
            return 0.0;
        }
        rsort($worth);

        // Lage niveaus werken aan een opdracht tegelijk.
        return $this->level < self::WEIGHS_ALL ? $worth[0] + 0.01 * array_sum($worth) : array_sum($worth);
    }

    /** @param array<string, int> $eaten */
    private function worth(string $name, PandaMap $map, array $eaten): float
    {
        $goal = PandaGoals::all()[$name];
        $steps = match ($goal['kind']) {
            'panda' => $this->stepsToEat($goal, $map, $eaten),
            'garden' => $this->stepsToGrow($goal, $map),
            default => $this->stepsToLay($goal, $map),
        };

        // Een gehaalde opdracht telt extra: hij kan niet meer kapot.
        return ($goal['points'] + 2) * ($steps === 0.0 ? 1.15 : self::DECAY ** $steps);
    }

    /**
     * @param array<string, mixed> $goal
     * @param array<string, int> $eaten
     */
    private function stepsToEat(array $goal, PandaMap $map, array $eaten): float
    {
        $steps = 0.0;
        foreach ($goal['eats'] as $color => $count) {
            $missing = max(0, $count - $eaten[$color]);
            if ($missing === 0) {
                continue;
            }
            $food = 0;
            foreach ($map->plots as $plot) {
                if ($plot['color'] === $color && $plot['improvement'] !== 'enclosure') {
                    $food += $plot['bamboo'];
                }
            }
            $steps += $missing + 0.8 * max(0, $missing - $food);
        }

        return $steps;
    }

    /** @param array<string, mixed> $goal */
    private function stepsToGrow(array $goal, PandaMap $map): float
    {
        $options = [];
        foreach ($map->plots as $spot => $plot) {
            if ($plot['color'] !== $goal['color']) {
                continue;
            }
            $extra = 0.0;
            if ($goal['improvement'] !== 'any' && $plot['improvement'] !== $goal['improvement']) {
                if ($plot['improvement'] !== null || $plot['bamboo'] > 0) {
                    continue;
                }
                $extra = 3.0;
            }
            $missing = $goal['height'] - $plot['bamboo'];
            if ($missing < 0) {
                // Te hoog: de panda moet eerst eten.
                $options[(string) $spot] = 1.0 + $extra;
                continue;
            }
            $grows = $plot['improvement'] === 'fertilizer' ? 2 : 1;
            $options[(string) $spot] = $extra + ceil($missing / $grows) + ($missing > 0 && !$map->irrigated((string) $spot) ? 1.0 : 0.0);
        }
        if (count($options) < $goal['count']) {
            return 4.0 + 2 * ($goal['count'] - count($options));
        }
        asort($options);
        $chosen = array_slice($options, 0, $goal['count'], true);
        // Buren groeien samen, dus meer percelen tegelijk kost minder dan de som.
        $steps = max($chosen) + 0.45 * (array_sum($chosen) - max($chosen));

        // De tuinier moet er aan het eind staan; wie als laatste iets laat groeien staat er vanzelf.
        return $steps === 0.0 && !isset($chosen[$map->gardener]) ? 1.0 : (float) $steps;
    }

    /** @param array<string, mixed> $goal */
    private function stepsToLay(array $goal, PandaMap $map): float
    {
        $best = 6.0;
        // Vormen beginnen op een perceel of, als er nog weinig ligt, op een plek naast de vijver.
        $starts = array_unique([...array_map(strval(...), array_keys($map->plots)), ...PandaMap::neighbours(PandaMap::POND)]);
        foreach ($starts as $start) {
            foreach (PandaGoals::placements($goal['shape'], $start) as $spots) {
                $steps = 0.0;
                foreach ($spots as $i => $spot) {
                    $plot = $map->plots[$spot] ?? null;
                    if ($spot === PandaMap::POND || ($plot !== null && $plot['color'] !== $goal['colors'][$i])) {
                        continue 2;
                    }
                    if ($plot === null) {
                        $steps += in_array(PandaMap::POND, PandaMap::neighbours($spot), true) ? 1.3 : 2.3;
                    } elseif (!$plot['wet']) {
                        $steps += 1.0;
                    }
                    if ($steps >= $best) {
                        continue 2;
                    }
                }
                $best = $steps;
            }
        }

        return $best;
    }
}
