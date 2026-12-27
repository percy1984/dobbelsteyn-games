<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Nim voor twee spelers: neem om de beurt lucifers uit één rij (zie docs/nim.md).
 *
 * Staat: ['players' => [seatNo, seatNo], 'startRows' => list<int>, 'rows' => list<int>,
 *         'maxTake' => int|null, 'last' => 'loses'|'wins', 'turn' => 0|1,
 *         'lastMove' => null|['player' => 0|1, 'row' => int, 'count' => int], 'winner' => null|0|1]
 * `turn`, `lastMove.player` en `winner` zijn indexen in `players`.
 */
final class Nim implements Game
{
    private const LAYOUTS = ['7-5-3' => [7, 5, 3], '15' => [15]];

    /** Het maximum per beurt, tenzij `max` op `free` staat. */
    private const MAX_TAKE = 3;

    /** Tot en met dit niveau ziet de bot alleen een zet die meteen wint. */
    private const LAST_NAIVE_LEVEL = 3;

    public function slug(): string
    {
        return 'nim';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 2;
    }

    public function settingsSchema(): array
    {
        return [
            // Bewust uitgeschreven: PHP maakt van de sleutel '15' een getal.
            ['key' => 'rows', 'type' => 'choice', 'default' => '7-5-3', 'choices' => ['7-5-3', '15']],
            ['key' => 'max', 'type' => 'choice', 'default' => '3', 'choices' => ['3', 'free']],
            ['key' => 'last', 'type' => 'choice', 'default' => 'loses', 'choices' => ['loses', 'wins']],
            ['key' => 'starter', 'type' => 'choice', 'default' => 'random', 'choices' => ['random', 'first', 'second']],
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

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        if (count($seatNos) !== 2) {
            throw new InvalidArgumentException('Nim heeft precies twee spelers nodig.');
        }

        $settings = $this->normalizeSettings($settings);
        $rows = self::LAYOUTS[$settings['rows']];

        return [
            'players' => array_values($seatNos),
            'startRows' => $rows,
            'rows' => $rows,
            // Met één rij geldt het maximum altijd: anders wint de beginner in één zet.
            'maxTake' => $settings['max'] === 'free' && count($rows) > 1 ? null : self::MAX_TAKE,
            'last' => $settings['last'],
            'turn' => match ($settings['starter']) {
                'first' => 0,
                'second' => 1,
                default => $rng->int(0, 1),
            },
            'lastMove' => null,
            'winner' => null,
        ];
    }

    public function view(array $state, int $seatNo): array
    {
        $players = $state['players'];
        $lastMove = $state['lastMove'];

        return [
            'startRows' => $state['startRows'],
            'rows' => $state['rows'],
            'maxTake' => $state['maxTake'],
            'last' => $state['last'],
            'lastMove' => $lastMove === null ? null : [
                'seat' => $players[$lastMove['player']],
                'row' => $lastMove['row'],
                'count' => $lastMove['count'],
            ],
            'turnSeat' => $state['winner'] === null ? $players[$state['turn']] : null,
            'winnerSeat' => $state['winner'] === null ? null : $players[$state['winner']],
        ];
    }

    public function activeSeats(array $state): array
    {
        return $state['winner'] === null ? [$state['players'][$state['turn']]] : [];
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        if ($state['winner'] !== null) {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }

        $row = $move['row'] ?? null;
        $count = $move['count'] ?? null;
        if (($move['type'] ?? null) !== 'take' || !is_int($row) || !is_int($count) || !isset($state['rows'][$row])) {
            throw new InvalidMove('Kies een rij en een aantal lucifers.');
        }
        if ($count < 1 || $count > $this->mostFrom($state['rows'][$row], $state['maxTake'])) {
            throw new InvalidMove('Zoveel lucifers kun je niet uit deze rij nemen.');
        }

        $player = $state['turn'];
        $state['rows'][$row] -= $count;
        $state['lastMove'] = ['player' => $player, 'row' => $row, 'count' => $count];
        if (array_sum($state['rows']) === 0) {
            $state['winner'] = $state['last'] === 'wins' ? $player : 1 - $player;
        } else {
            $state['turn'] = 1 - $player;
        }

        return $state;
    }

    public function outcome(array $state): ?array
    {
        return $state['winner'] === null ? null : ['winners' => [$state['players'][$state['winner']]]];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }

        $moves = $this->moves($state['rows'], $state['maxTake']);
        if (BotErrors::happens($level, $rng)) {
            return $rng->pick($moves);
        }

        $memo = [];
        $good = array_values(array_filter($moves, function (array $move) use ($state, $level, &$memo): bool {
            $rows = $state['rows'];
            $rows[$move['row']] -= $move['count'];

            return $level <= self::LAST_NAIVE_LEVEL
                ? array_sum($rows) === ($state['last'] === 'wins' ? 0 : 1)
                : !$this->canWin($rows, $state['maxTake'], $state['last'], $memo);
        }));

        return $rng->pick($good === [] ? $moves : $good);
    }

    /**
     * Kan de speler die nu aan zet is altijd winnen? Rekent alle standen door (hooguit 192).
     *
     * @param list<int> $rows
     * @param array<string, bool> $memo
     */
    private function canWin(array $rows, ?int $maxTake, string $last, array &$memo): bool
    {
        if (array_sum($rows) === 0) {
            // De ander nam de laatste lucifer.
            return $last === 'loses';
        }

        $key = implode('-', $rows);
        if (!isset($memo[$key])) {
            $memo[$key] = false;
            foreach ($this->moves($rows, $maxTake) as $move) {
                $next = $rows;
                $next[$move['row']] -= $move['count'];
                if (!$this->canWin($next, $maxTake, $last, $memo)) {
                    $memo[$key] = true;
                    break;
                }
            }
        }

        return $memo[$key];
    }

    /**
     * @param list<int> $rows
     * @return list<array{type: 'take', row: int, count: int}>
     */
    private function moves(array $rows, ?int $maxTake): array
    {
        $moves = [];
        foreach ($rows as $row => $size) {
            for ($count = 1; $count <= $this->mostFrom($size, $maxTake); $count++) {
                $moves[] = ['type' => 'take', 'row' => $row, 'count' => $count];
            }
        }

        return $moves;
    }

    private function mostFrom(int $size, ?int $maxTake): int
    {
        return $maxTake === null ? $size : min($size, $maxTake);
    }
}
