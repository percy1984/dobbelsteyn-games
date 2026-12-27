<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Super-Tic-Tac-Toe voor twee spelers (zie docs/super-tic-tac-toe.md).
 *
 * Staat: ['players' => [seatNo, seatNo], 'cells' => 81 tekens, 'boards' => 9 tekens, 'forced' => int,
 *         'turn' => 0|1, 'tie' => 'draw'|'most-boards', 'lastMove' => null|[int, int], 'lastPlayer' => 0|1|null]
 * `cells` staat per klein bord achter elkaar (bord * 9 + vakje): '.', '0' (X) of '1' (O). `boards` is per
 * klein bord '.', '0', '1' of '=' (vol zonder winnaar). `forced` is het bord waarin gespeeld moet worden,
 * of -1 bij een vrije keuze.
 */
final class SuperTicTacToe implements Game
{
    public const LINES = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
    ];
    private const MARKS = ['X', 'O'];

    private readonly SuperTicTacToeBot $bot;

    /** @param float $botBudgetMs hoelang een bot over een zet mag nadenken */
    public function __construct(float $botBudgetMs = 700)
    {
        $this->bot = new SuperTicTacToeBot($botBudgetMs);
    }

    public function slug(): string
    {
        return 'super-tic-tac-toe';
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
            ['key' => 'tie', 'type' => 'choice', 'default' => 'draw', 'choices' => ['draw', 'most-boards']],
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
            throw new InvalidArgumentException('Super-Tic-Tac-Toe heeft precies twee spelers nodig.');
        }
        $settings = $this->normalizeSettings($settings);

        return [
            'players' => array_values($seatNos),
            'cells' => str_repeat('.', 81),
            'boards' => str_repeat('.', 9),
            'forced' => -1,
            'turn' => match ($settings['starter']) {
                'first' => 0,
                'second' => 1,
                default => $rng->int(0, 1),
            },
            'tie' => $settings['tie'],
            'lastMove' => null,
            'lastPlayer' => null,
        ];
    }

    public function view(array $state, int $seatNo): array
    {
        $players = $state['players'];
        $mark = static fn (string $char): ?string => self::MARKS[$char] ?? null;
        $over = self::isOver($state);
        $winner = $over ? self::winner($state) : null;
        $me = array_search($seatNo, $players, true);

        return [
            'boards' => array_map(
                static fn (string $cells): array => array_map($mark, str_split($cells)),
                str_split($state['cells'], 9),
            ),
            // Per klein bord: null (open), 'X', 'O' of 'draw' (vol zonder winnaar).
            'boardResults' => array_map(
                static fn (string $char): ?string => $char === '=' ? 'draw' : $mark($char),
                str_split($state['boards']),
            ),
            'allowedBoards' => $over ? [] : self::allowedBoards($state),
            'marks' => [(string) $players[0] => 'X', (string) $players[1] => 'O'],
            'yourMark' => $me === false ? null : self::MARKS[$me],
            'turnSeat' => $over ? null : $players[$state['turn']],
            'winnerSeat' => $winner === null ? null : $players[$winner],
            'line' => self::line($state['boards']),
            'tie' => $state['tie'],
            'lastMove' => $state['lastMove'] === null ? null : [
                'seat' => $players[$state['lastPlayer']],
                'board' => $state['lastMove'][0],
                'cell' => $state['lastMove'][1],
            ],
        ];
    }

    public function activeSeats(array $state): array
    {
        return self::isOver($state) ? [] : [$state['players'][$state['turn']]];
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        if (self::isOver($state)) {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }

        $board = $move['board'] ?? null;
        $cell = $move['cell'] ?? null;
        if (($move['type'] ?? null) !== 'place' || !is_int($board) || !is_int($cell) || $cell < 0 || $cell > 8) {
            throw new InvalidMove('Kies een bord en een vakje.');
        }
        if (!in_array($board, self::allowedBoards($state), true)) {
            throw new InvalidMove('In dit bord mag je nu niet spelen.');
        }
        if ($state['cells'][$board * 9 + $cell] !== '.') {
            throw new InvalidMove('Dat vakje is al bezet.');
        }

        return [...self::place($state, $board, $cell), 'lastMove' => [$board, $cell], 'lastPlayer' => $state['turn']];
    }

    public function outcome(array $state): ?array
    {
        if (!self::isOver($state)) {
            return null;
        }
        $winner = self::winner($state);

        return ['winners' => $winner === null ? [] : [$state['players'][$winner]]];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }
        [$board, $cell] = $this->bot->move($state, $level, $rng);

        return ['type' => 'place', 'board' => $board, 'cell' => $cell];
    }

    /**
     * Zet het teken van wie er aan de beurt is, zonder te controleren of het mag (ook voor de bot).
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public static function place(array $state, int $board, int $cell): array
    {
        $mark = (string) $state['turn'];
        $state['cells'][$board * 9 + $cell] = $mark;
        $small = substr($state['cells'], $board * 9, 9);
        if (self::hasLine($small, $mark)) {
            $state['boards'][$board] = $mark;
        } elseif (!str_contains($small, '.')) {
            $state['boards'][$board] = '=';
        }
        // Het vakje wijst het volgende bord aan; is dat al beslist, dan kiest de ander zelf.
        $state['forced'] = $state['boards'][$cell] === '.' ? $cell : -1;
        $state['turn'] = 1 - $state['turn'];

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @return list<int>
     */
    public static function allowedBoards(array $state): array
    {
        if ($state['forced'] >= 0) {
            return [$state['forced']];
        }
        $open = [];
        for ($board = 0; $board < 9; $board++) {
            if ($state['boards'][$board] === '.') {
                $open[] = $board;
            }
        }

        return $open;
    }

    /** @param array<string, mixed> $state */
    public static function isOver(array $state): bool
    {
        return !str_contains($state['boards'], '.') || self::line($state['boards']) !== null;
    }

    /**
     * De winnaar van een afgelopen spel (0, 1 of null bij gelijkspel).
     *
     * @param array<string, mixed> $state
     */
    public static function winner(array $state): ?int
    {
        $line = self::line($state['boards']);
        if ($line !== null) {
            return (int) $state['boards'][$line[0]];
        }
        if ($state['tie'] === 'draw') {
            return null;
        }

        return match (substr_count($state['boards'], '0') <=> substr_count($state['boards'], '1')) {
            1 => 0,
            -1 => 1,
            default => null,
        };
    }

    /** @return list<int>|null */
    private static function line(string $boards): ?array
    {
        foreach (self::LINES as $line) {
            $mark = $boards[$line[0]];
            if (($mark === '0' || $mark === '1') && $mark === $boards[$line[1]] && $mark === $boards[$line[2]]) {
                return $line;
            }
        }

        return null;
    }

    public static function hasLine(string $nine, string $mark): bool
    {
        foreach (self::LINES as [$a, $b, $c]) {
            if ($nine[$a] === $mark && $nine[$b] === $mark && $nine[$c] === $mark) {
                return true;
            }
        }

        return false;
    }
}
