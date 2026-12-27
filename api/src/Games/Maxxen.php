<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Maxxen (mexen): met twee dobbelstenen zo hoog mogelijk gooien; de laagste van de ronde verliest een
 * leven. 2-1 is Mex, het hoogst, en kost de verliezer extra. Zie `docs/maxxen.md`.
 *
 * Staat:
 *  - `players` plaatsnummers; andere lijsten gebruiken de index hierin
 *  - `lives` per speler, 0 is eruit
 *  - `order`: wie er in deze (deel)ronde gooit, op volgorde; `at`: wie nu aan de beurt is
 *  - `limit`: zoveel worpen mag je; de beginner bepaalt het voor de rest
 *  - `throws`, `scores`: worpen en stand per speler in deze (deel)ronde, null als er nog niet gegooid is
 *  - `mexes`: aantal keer Mex in deze ronde, `tie`: is dit een beslissing tussen gelijke laagsten
 */
final class Maxxen implements EventedGame
{
    public const MEX = 1000;
    private const MAX_THROWS = 3;

    public function slug(): string
    {
        return 'maxxen';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 10;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'lives', 'type' => 'choice', 'default' => '6', 'choices' => ['3', '6']],
            ['key' => 'mex', 'type' => 'choice', 'default' => 'double', 'choices' => ['double', 'normal']],
        ];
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

    /** De score van een worp: 3 en 5 is 53, 4 en 4 is 400, 2 en 1 is Mex (1000). */
    public static function score(int $a, int $b): int
    {
        if ($a === $b) {
            return 100 * $a;
        }
        $score = 10 * max($a, $b) + min($a, $b);

        return $score === 21 ? self::MEX : $score;
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $count = count($seatNos);
        if ($count < $this->minPlayers() || $count > $this->maxPlayers()) {
            throw new InvalidArgumentException('Maxxen is voor 2 tot 10 spelers.');
        }
        $settings = $this->normalizeSettings($settings);
        $state = [
            'settings' => $settings,
            'players' => array_values($seatNos),
            'lives' => array_fill(0, $count, (int) $settings['lives']),
            'round' => 0,
            'phase' => 'throw',
        ];
        $events = [];

        return new GameStep($this->newRound($state, $rng->int(0, $count - 1), $events), $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function newRound(array $state, int $starter, array &$events): array
    {
        $count = count($state['players']);
        $order = [];
        for ($i = 0; $i < $count; $i++) {
            $player = ($starter + $i) % $count;
            if ($state['lives'][$player] > 0) {
                $order[] = $player;
            }
        }
        $state['round']++;
        $state['mexes'] = 0;
        $events[] = ['type' => 'roundStarted', 'round' => $state['round'], 'starter' => $state['players'][$order[0]]];

        return $this->deal($state, $order, self::MAX_THROWS, false);
    }

    /**
     * Zet een ronde of een beslissing klaar.
     *
     * @param array<string, mixed> $state
     * @param list<int> $order
     * @return array<string, mixed>
     */
    private function deal(array $state, array $order, int $limit, bool $tie): array
    {
        $count = count($state['players']);

        return [
            ...$state,
            'order' => $order,
            'at' => 0,
            'limit' => $limit,
            'tie' => $tie,
            'dice' => null,
            'throws' => array_fill(0, $count, 0),
            'scores' => array_fill(0, $count, null),
        ];
    }

    public function activeSeats(array $state): array
    {
        return $state['phase'] === 'over' ? [] : [$state['players'][$state['order'][$state['at']]]];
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
        $player = $state['order'][$state['at']];
        $type = $move['type'] ?? null;
        $events = [];

        if ($type === 'stop') {
            if ($state['throws'][$player] === 0) {
                throw new InvalidMove('Je moet minstens een keer gooien.');
            }
            $events[] = ['type' => 'stopped', 'seat' => $seatNo, 'score' => $state['scores'][$player]];

            return new GameStep($this->endTurn($state, $events), $events);
        }
        if ($type !== 'throw') {
            throw new InvalidMove('Onbekende zet.');
        }

        $dice = [$rng->int(1, 6), $rng->int(1, 6)];
        rsort($dice);
        $score = self::score(...$dice);
        $state['dice'] = $dice;
        $state['scores'][$player] = $score;
        $state['throws'][$player]++;
        // Hoger dan Mex kan niet, dus dan is de beurt meteen klaar.
        $done = $score === self::MEX || $state['throws'][$player] >= $state['limit'];
        $events[] = [
            'type' => 'thrown',
            'seat' => $seatNo,
            'dice' => $dice,
            'score' => $score,
            'throws' => $state['throws'][$player],
            'done' => $done,
        ];

        return new GameStep($done ? $this->endTurn($state, $events) : $state, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function endTurn(array $state, array &$events): array
    {
        $player = $state['order'][$state['at']];
        if (!$state['tie']) {
            $state['mexes'] += $state['scores'][$player] === self::MEX ? 1 : 0;
            if ($state['at'] === 0) {
                $state['limit'] = $state['throws'][$player];
            }
        }
        if ($state['at'] < count($state['order']) - 1) {
            $state['at']++;
            $state['dice'] = null;

            return $state;
        }

        $scores = array_map(static fn (int $p): int => $state['scores'][$p], $state['order']);
        $lowest = array_values(array_filter($state['order'], static fn (int $p): bool => $state['scores'][$p] === min($scores)));
        if (count($lowest) > 1) {
            $events[] = ['type' => 'tied', 'seats' => array_map(static fn (int $p): int => $state['players'][$p], $lowest), 'score' => min($scores)];

            return $this->deal($state, $lowest, 1, true);
        }

        return $this->loseLives($state, $lowest[0], $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function loseLives(array $state, int $loser, array &$events): array
    {
        $loss = $state['settings']['mex'] === 'double' && $state['mexes'] > 0 ? 2 * $state['mexes'] : 1;
        $loss = min($loss, $state['lives'][$loser]);
        $state['lives'][$loser] -= $loss;
        $events[] = [
            'type' => 'lost',
            'seat' => $state['players'][$loser],
            'loss' => $loss,
            'lives' => $state['lives'][$loser],
            'mexes' => $state['mexes'],
        ];
        if (count(array_filter($state['lives'])) === 1) {
            return [...$state, 'phase' => 'over'];
        }

        // Ligt de verliezer eruit, dan begint vanzelf de eerstvolgende die nog meedoet.
        return $this->newRound($state, $loser, $events);
    }

    public function outcome(array $state): ?array
    {
        if ($state['phase'] !== 'over') {
            return null;
        }
        $winner = array_key_first(array_filter($state['lives']));

        return ['winners' => [$state['players'][$winner]]];
    }

    public function view(array $state, int $seatNo): array
    {
        $over = $state['phase'] === 'over';
        $turn = $state['order'][$state['at']];

        return [
            'round' => $state['round'],
            'phase' => $state['phase'],
            'settings' => $state['settings'],
            'turnSeat' => $over ? null : $state['players'][$turn],
            'limit' => $state['limit'],
            // Pas na de beurt van de beginner ligt het aantal worpen vast.
            'limitFixed' => $state['tie'] || $state['at'] > 0,
            'tie' => $state['tie'],
            'mexes' => $state['mexes'],
            'dice' => $state['dice'],
            'canStop' => !$over && $state['players'][$turn] === $seatNo && $state['throws'][$turn] > 0,
            'players' => array_map(static fn (int $seat, int $lives, int $throws, ?int $score, int $p): array => [
                'seat' => $seat,
                'lives' => $lives,
                'throws' => $throws,
                'score' => $score,
                'playing' => in_array($p, $state['order'], true),
            ], $state['players'], $state['lives'], $state['throws'], $state['scores'], array_keys($state['players'])),
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        $player = $state['order'][$state['at']];
        if ($state['throws'][$player] === 0) {
            return ['type' => 'throw'];
        }
        $score = $state['scores'][$player];
        if ($level <= 3) {
            // Een vaste grens, zonder naar de anderen te kijken.
            $stop = BotErrors::happens($level, $rng) ? $rng->int(0, 1) === 1 : $score >= 61;

            return ['type' => $stop ? 'stop' : 'throw'];
        }
        if (BotErrors::happens($level, $rng)) {
            return ['type' => $rng->int(0, 1) === 1 ? 'stop' : 'throw'];
        }

        return ['type' => MaxxenOdds::shouldStop($state, $score) ? 'stop' : 'throw'];
    }
}
