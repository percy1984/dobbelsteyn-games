<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Pandatuin: leg percelen, breng er water heen, laat bamboe groeien en haal opdrachten.
 * Zie `docs/pandatuin.md`.
 *
 * Staat (spelers zijn indexen in `players`):
 *  - `map` de tuin (zie `PandaMap`)
 *  - `deck` percelen `[kleur, verbetering|null]`, `goals` per soort de stapel opdrachten; bovenste eerst
 *  - `channels` en `improvements` wat er nog in de voorraad ligt
 *  - `players` per speler `seat`, `hand` (opdrachten), `done` (gehaalde opdrachten), `eaten` per kleur,
 *    `channels`, `improvements` per soort, `turns` en `bonus` (haalde als eerste genoeg opdrachten)
 *  - `turn` de beurt: `player`, `weather`, `need` (wat er eerst gekozen moet worden), `drawn` (getrokken
 *    percelen), `left` (acties over), `used` (gedane acties)
 *  - `lastTurns` hoeveel beurten er nog komen nadat iemand genoeg opdrachten had
 *  - `result` na afloop de punten per speler
 */
final class PandaGarden implements EventedGame
{
    public const ACTIONS = ['plots', 'channel', 'gardener', 'panda', 'goal'];
    public const WEATHER = ['sun', 'rain', 'wind', 'storm', 'clouds', 'choice'];
    public const HAND = 5;
    public const BONUS = 2;
    /** Hoeveel opdrachten het einde inluiden, per aantal spelers. */
    private const GOAL = [2 => 9, 3 => 8, 4 => 7];
    /** Vangnet: haalt niemand het, dan stopt het spel na zoveel beurten per speler. */
    private const MAX_TURNS = 40;

    public function slug(): string
    {
        return 'pandatuin';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 4;
    }

    public function settingsSchema(): array
    {
        return [];
    }

    public function normalizeSettings(array $settings): array
    {
        return [];
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $count = count($seatNos);
        if (!isset(self::GOAL[$count])) {
            throw new InvalidArgumentException('Pandatuin is voor twee tot vier spelers.');
        }
        $deck = [];
        foreach (['green' => 11, 'yellow' => 9, 'pink' => 7] as $color => $plots) {
            for ($i = 0; $i < $plots; $i++) {
                $deck[] = [$color, PandaMap::IMPROVEMENTS[$i] ?? null];
            }
        }
        $goals = array_fill_keys(PandaGoals::KINDS, []);
        foreach (PandaGoals::all() as $name => $goal) {
            $goals[$goal['kind']][] = $name;
        }
        $goals = array_map($rng->shuffle(...), $goals);
        $players = [];
        foreach (array_values($seatNos) as $seat) {
            $hand = [];
            foreach (PandaGoals::KINDS as $kind) {
                $hand[] = array_shift($goals[$kind]);
            }
            $players[] = [
                'seat' => $seat, 'hand' => $hand, 'done' => [], 'eaten' => array_fill_keys(PandaMap::COLORS, 0),
                'channels' => 0, 'improvements' => array_fill_keys(PandaMap::IMPROVEMENTS, 0), 'turns' => 0, 'bonus' => false,
            ];
        }
        $first = $rng->int(0, $count - 1);

        return $this->beginTurn([
            'map' => (new PandaMap())->toArray(),
            'deck' => $rng->shuffle($deck),
            'goals' => $goals,
            'channels' => 20,
            'improvements' => array_fill_keys(PandaMap::IMPROVEMENTS, 3),
            'players' => $players,
            'turn' => null,
            'lastTurns' => null,
            'result' => null,
        ], $first, $rng, [['type' => 'started', 'seat' => $players[$first]['seat']]]);
    }

    // Beurten

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function beginTurn(array $state, int $player, Rng $rng, array $events): GameStep
    {
        $weather = $state['players'][$player]['turns'] === 0 ? null : $rng->pick(self::WEATHER);
        $state['players'][$player]['turns']++;
        $state['turn'] = ['player' => $player, 'weather' => null, 'need' => null, 'drawn' => [], 'left' => 2, 'used' => []];
        $events[] = ['type' => 'turn', 'seat' => $state['players'][$player]['seat'], 'weather' => $weather];

        return $weather === null ? new GameStep($state, $events) : $this->weather($state, $weather, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function weather(array $state, string $face, array $events): GameStep
    {
        $map = PandaMap::from($state['map']);
        $state['turn']['weather'] = $face;
        $state['turn']['left'] = $face === 'sun' ? 3 : 2;
        $state['turn']['need'] = match ($face) {
            'choice' => 'choice',
            'rain' => $this->rainTargets($map) === [] ? null : 'rain',
            'storm' => $this->stormTargets($map) === [] ? null : 'storm',
            // Zijn de verbeteringen op, dan kies je ander weer.
            'clouds' => array_sum($state['improvements']) === 0 ? 'choice' : 'clouds',
            default => null,
        };

        return new GameStep($state, $events);
    }

    /** @return list<string> */
    private function rainTargets(PandaMap $map): array
    {
        return array_values(array_filter(
            array_keys($map->plots),
            static fn (string $plot): bool => $map->irrigated($plot) && $map->plots[$plot]['bamboo'] < PandaMap::MAX_HEIGHT,
        ));
    }

    /** @return list<string> */
    private function stormTargets(PandaMap $map): array
    {
        return array_values(array_diff(array_keys($map->plots), [$map->panda]));
    }

    /** @return list<string> weer dat je mag kiezen */
    private function weatherChoices(array $state): array
    {
        return array_values(array_filter(
            self::WEATHER,
            static fn (string $face): bool => $face !== 'choice' && ($face !== 'clouds' || array_sum($state['improvements']) > 0),
        ));
    }

    /** @return list<string> acties die nu kunnen */
    private function actions(array $state): array
    {
        $turn = $state['turn'];
        if ($turn === null || $turn['need'] !== null || $turn['left'] === 0) {
            return [];
        }
        $map = PandaMap::from($state['map']);
        $possible = [
            'plots' => $state['deck'] !== [],
            'channel' => $state['channels'] > 0,
            'gardener' => $map->reach($map->gardener) !== [],
            'panda' => $map->reach($map->panda) !== [],
            'goal' => count($state['players'][$turn['player']]['hand']) < self::HAND && array_filter($state['goals']) !== [],
        ];
        $repeated = count($turn['used']) !== count(array_unique($turn['used']));

        return array_values(array_filter(self::ACTIONS, static fn (string $action): bool => $possible[$action]
            // Alleen met wind mag je een keer hetzelfde doen.
            && (!in_array($action, $turn['used'], true) || ($turn['weather'] === 'wind' && !$repeated))));
    }

    public function activeSeats(array $state): array
    {
        return $state['turn'] === null ? [] : [$state['players'][$state['turn']['player']]['seat']];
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
        $type = $move['type'] ?? null;
        $to = $move['to'] ?? null;
        $need = $state['turn']['need'];
        // Inleveren mag altijd: door regen of onweer kan een gehaalde opdracht weer verdwijnen.
        if ($need !== null && $type !== 'complete') {
            return $type === $need ? $this->answer($state, $need, $move) : throw new InvalidMove('Maak eerst je keuze af.');
        }
        if (in_array($type, self::ACTIONS, true)) {
            if (!in_array($type, $this->actions($state), true)) {
                throw new InvalidMove('Die actie kan nu niet.');
            }
            $state['turn']['left']--;
            $state['turn']['used'][] = $type;
        }

        return match ($type) {
            'plots' => $this->drawPlots($state),
            'channel' => $this->takeChannel($state),
            'gardener', 'panda' => $this->walk($state, $type, $to),
            'goal' => $this->drawGoal($state, $move['kind'] ?? null),
            'dig' => $this->dig($state, $to),
            'improve' => $this->improve($state, $move['improvement'] ?? null, $to),
            'complete' => $this->complete($state, $move['goal'] ?? null),
            'endTurn' => $this->endTurn($state, $rng),
            default => throw new InvalidMove('Onbekende zet.'),
        };
    }

    /**
     * De keuze bij het weer, of welk getrokken perceel waar komt.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private function answer(array $state, string $need, array $move): GameStep
    {
        $map = PandaMap::from($state['map']);
        $to = $move['to'] ?? null;
        $seat = $state['players'][$state['turn']['player']]['seat'];
        $state['turn']['need'] = null;
        switch ($need) {
            case 'choice':
                $face = $move['weather'] ?? null;
                if (!in_array($face, $this->weatherChoices($state), true)) {
                    throw new InvalidMove('Kies het weer.');
                }

                return $this->weather($state, $face, [['type' => 'weather', 'seat' => $seat, 'weather' => $face]]);
            case 'clouds':
                $improvement = $move['improvement'] ?? null;
                if (!is_string($improvement) || ($state['improvements'][$improvement] ?? 0) === 0) {
                    throw new InvalidMove('Kies een verbetering die er nog is.');
                }
                $state['improvements'][$improvement]--;
                $state['players'][$state['turn']['player']]['improvements'][$improvement]++;

                return new GameStep($state, [['type' => 'gotImprovement', 'seat' => $seat, 'improvement' => $improvement]]);
            case 'rain':
                if (!in_array($to, $this->rainTargets($map), true)) {
                    throw new InvalidMove('Daar kan nu geen bamboe groeien.');
                }
                $map->grow($to);

                return $this->mapStep($state, $map, ['type' => 'rain', 'seat' => $seat, 'to' => $to]);
            case 'storm':
                if (!in_array($to, $this->stormTargets($map), true)) {
                    throw new InvalidMove('Kies een ander perceel voor de panda.');
                }

                return $this->eat($state, $map, 'storm', $to);
            default:
                $index = $move['plot'] ?? null;
                $plot = is_int($index) ? ($state['turn']['drawn'][$index] ?? null) : null;
                if ($plot === null || !in_array($to, $map->openSpots(), true)) {
                    throw new InvalidMove('Dat perceel kan daar niet liggen.');
                }
                $rest = $state['turn']['drawn'];
                unset($rest[$index]);
                array_push($state['deck'], ...array_values($rest));
                $state['turn']['drawn'] = [];
                $map->place($to, ...$plot);

                return $this->mapStep($state, $map, ['type' => 'placed', 'seat' => $seat, 'to' => $to, 'color' => $plot[0], 'improvement' => $plot[1]]);
        }
    }

    /**
     * Bewaart de tuin en zet de nieuwe hoogtes bij de gebeurtenis.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $event
     */
    private function mapStep(array $state, PandaMap $map, array $event): GameStep
    {
        $changed = array_diff_assoc($map->heights(), PandaMap::from($state['map'])->heights());
        $heights = array_map(static fn (string $plot): array => ['at' => $plot, 'bamboo' => $changed[$plot]], array_map(strval(...), array_keys($changed)));
        $state['map'] = $map->toArray();

        return new GameStep($state, [[...$event, 'heights' => $heights]]);
    }

    /** @param array<string, mixed> $state */
    private function drawPlots(array $state): GameStep
    {
        $state['turn']['drawn'] = array_splice($state['deck'], 0, 3);
        $state['turn']['need'] = 'place';

        return new GameStep($state, []);
    }

    /** @param array<string, mixed> $state */
    private function takeChannel(array $state): GameStep
    {
        $player = $state['turn']['player'];
        $state['channels']--;
        $state['players'][$player]['channels']++;

        return new GameStep($state, [['type' => 'tookChannel', 'seat' => $state['players'][$player]['seat']]]);
    }

    /** @param array<string, mixed> $state */
    private function walk(array $state, string $figure, mixed $to): GameStep
    {
        $map = PandaMap::from($state['map']);
        if (!in_array($to, $map->reach($figure === 'panda' ? $map->panda : $map->gardener), true)) {
            throw new InvalidMove('Daar kan de ' . ($figure === 'panda' ? 'panda' : 'tuinier') . ' niet in een rechte lijn heen.');
        }
        if ($figure === 'panda') {
            return $this->eat($state, $map, 'panda', $to);
        }
        $map->moveGardener($to);

        return $this->mapStep($state, $map, ['type' => 'gardener', 'seat' => $state['players'][$state['turn']['player']]['seat'], 'to' => $to]);
    }

    /** @param array<string, mixed> $state */
    private function eat(array $state, PandaMap $map, string $type, string $to): GameStep
    {
        $player = $state['turn']['player'];
        $color = $map->movePanda($to);
        if ($color !== null) {
            $state['players'][$player]['eaten'][$color]++;
        }

        return $this->mapStep($state, $map, ['type' => $type, 'seat' => $state['players'][$player]['seat'], 'to' => $to, 'ate' => $color]);
    }

    /** @param array<string, mixed> $state */
    private function drawGoal(array $state, mixed $kind): GameStep
    {
        if (!is_string($kind) || ($state['goals'][$kind] ?? []) === []) {
            throw new InvalidMove('Van die soort zijn er geen opdrachten meer.');
        }
        $player = $state['turn']['player'];
        $state['players'][$player]['hand'][] = array_shift($state['goals'][$kind]);

        return new GameStep($state, [['type' => 'drewGoal', 'seat' => $state['players'][$player]['seat'], 'kind' => $kind]]);
    }

    /** @param array<string, mixed> $state */
    private function dig(array $state, mixed $edge): GameStep
    {
        $player = $state['turn']['player'];
        $map = PandaMap::from($state['map']);
        if ($state['players'][$player]['channels'] === 0 || !in_array($edge, $map->openEdges(), true)) {
            throw new InvalidMove('Daar kun je geen kanaal leggen.');
        }
        $state['players'][$player]['channels']--;
        $map->dig($edge);

        return $this->mapStep($state, $map, ['type' => 'dug', 'seat' => $state['players'][$player]['seat'], 'to' => $edge]);
    }

    /** @param array<string, mixed> $state */
    private function improve(array $state, mixed $improvement, mixed $to): GameStep
    {
        $player = $state['turn']['player'];
        $map = PandaMap::from($state['map']);
        if (!is_string($improvement) || ($state['players'][$player]['improvements'][$improvement] ?? 0) === 0 || !in_array($to, $map->improvable(), true)) {
            throw new InvalidMove('Die verbetering kan daar niet.');
        }
        $state['players'][$player]['improvements'][$improvement]--;
        $map->improve($to, $improvement);

        return $this->mapStep($state, $map, ['type' => 'improved', 'seat' => $state['players'][$player]['seat'], 'to' => $to, 'improvement' => $improvement]);
    }

    /** @param array<string, mixed> $state */
    private function complete(array $state, mixed $goal): GameStep
    {
        $index = $state['turn']['player'];
        $player = $state['players'][$index];
        if (!in_array($goal, $player['hand'], true) || !PandaGoals::reached($goal, PandaMap::from($state['map']), $player['eaten'])) {
            throw new InvalidMove('Die opdracht heb je nog niet gehaald.');
        }
        foreach (PandaGoals::all()[$goal]['eats'] ?? [] as $color => $count) {
            // De opgegeten bamboe gaat terug naar de voorraad.
            $player['eaten'][$color] -= $count;
            $state['map']['stock'][$color] += $count;
        }
        $player['hand'] = array_values(array_diff($player['hand'], [$goal]));
        $player['done'][] = $goal;
        $events = [['type' => 'completed', 'seat' => $player['seat'], 'goal' => $goal, 'points' => PandaGoals::points($goal)]];
        if ($state['lastTurns'] === null && count($player['done']) >= self::GOAL[count($state['players'])]) {
            $player['bonus'] = true;
            $state['lastTurns'] = count($state['players']);
            $events[] = ['type' => 'lastRound', 'seat' => $player['seat']];
        }
        $state['players'][$index] = $player;

        return new GameStep($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function endTurn(array $state, Rng $rng): GameStep
    {
        if ($this->actions($state) !== []) {
            throw new InvalidMove('Je hebt nog een actie.');
        }
        $next = ($state['turn']['player'] + 1) % count($state['players']);
        if ($state['lastTurns'] !== null) {
            $state['lastTurns']--;
        }
        // Een laatste ronde wordt altijd afgemaakt.
        if ($state['lastTurns'] === 0 || ($state['lastTurns'] === null && $state['players'][$next]['turns'] >= self::MAX_TURNS)) {
            return $this->finish($state);
        }

        return $this->beginTurn($state, $next, $rng, []);
    }

    /** @param array<string, mixed> $state */
    private function finish(array $state): GameStep
    {
        $scores = [];
        foreach ($state['players'] as $player) {
            $points = array_fill_keys(PandaGoals::KINDS, 0);
            foreach ($player['done'] as $goal) {
                $points[PandaGoals::kind($goal)] += PandaGoals::points($goal);
            }
            $bonus = $player['bonus'] ? self::BONUS : 0;
            $scores[] = ['seat' => $player['seat'], ...$points, 'bonus' => $bonus, 'total' => array_sum($points) + $bonus];
        }
        // Bij een gelijke stand beslissen de panda-opdrachten.
        $rank = static fn (array $score): array => [$score['total'], $score['panda']];
        $best = max(array_map($rank, $scores));
        $state['turn'] = null;
        $state['result'] = [
            'scores' => $scores,
            'winners' => array_values(array_column(array_filter($scores, static fn (array $score): bool => $rank($score) === $best), 'seat')),
        ];

        return new GameStep($state, [['type' => 'ended', ...$state['result']]]);
    }

    public function outcome(array $state): ?array
    {
        return $state['result'] === null ? null : ['winners' => $state['result']['winners']];
    }

    public function view(array $state, int $seatNo): array
    {
        $map = PandaMap::from($state['map']);
        $me = array_search($seatNo, array_column($state['players'], 'seat'), true);
        $turn = $state['turn'];
        $mine = $turn !== null && $turn['player'] === $me;
        $player = $me === false ? null : $state['players'][$me];

        return [
            'plots' => array_map(static fn (string $spot, array $plot): array => [
                'at' => $spot, 'color' => $plot['color'], 'bamboo' => $plot['bamboo'], 'improvement' => $plot['improvement'], 'wet' => $map->irrigated($spot),
            ], array_map(strval(...), array_keys($map->plots)), array_values($map->plots)),
            'channels' => $map->channels,
            'gardener' => $map->gardener,
            'panda' => $map->panda,
            'deck' => count($state['deck']),
            'stock' => ['channels' => $state['channels'], 'improvements' => $state['improvements'], 'goals' => array_map(count(...), $state['goals']), 'bamboo' => $map->stock],
            'goal' => self::GOAL[count($state['players'])],
            'lastRound' => $state['lastTurns'] !== null,
            'players' => array_map(static fn (array $player): array => [
                'seat' => $player['seat'],
                'goals' => count($player['hand']),
                'done' => $player['done'],
                'points' => array_sum(array_map(PandaGoals::points(...), $player['done'])) + ($player['bonus'] ? self::BONUS : 0),
                'eaten' => $player['eaten'],
                'channels' => $player['channels'],
                'improvements' => $player['improvements'],
            ], $state['players']),
            'hand' => $player === null ? [] : array_map(static fn (string $goal): array => [
                'goal' => $goal, 'points' => PandaGoals::points($goal), 'reached' => PandaGoals::reached($goal, $map, $player['eaten']),
            ], $player['hand']),
            'turn' => $turn === null ? null : [
                'seat' => $state['players'][$turn['player']]['seat'], 'weather' => $turn['weather'], 'need' => $turn['need'],
                'left' => $turn['left'], 'used' => $turn['used'],
            ],
            // Alles wat je nu kunt doen, met de plekken waar het mag.
            'options' => !$mine ? null : [
                'actions' => $this->actions($state),
                'end' => $turn['need'] === null && $this->actions($state) === [],
                'weather' => $turn['need'] === 'choice' ? $this->weatherChoices($state) : [],
                'rain' => $turn['need'] === 'rain' ? $this->rainTargets($map) : [],
                'storm' => $turn['need'] === 'storm' ? $this->stormTargets($map) : [],
                'drawn' => array_map(static fn (array $plot): array => ['color' => $plot[0], 'improvement' => $plot[1]], $turn['drawn']),
                'spots' => $turn['need'] === 'place' ? $map->openSpots() : [],
                'gardener' => $map->reach($map->gardener),
                'panda' => $map->reach($map->panda),
                'edges' => $turn['need'] === null && $player['channels'] > 0 ? $map->openEdges() : [],
                'improve' => $turn['need'] === null && array_sum($player['improvements']) > 0 ? $map->improvable() : [],
            ],
            'result' => $state['result'],
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        // De bot krijgt precies te zien wat een mens op die plaats ziet.
        return (new PandaBot($level))->move($this->view($state, $seatNo), $seatNo, $rng);
    }
}
