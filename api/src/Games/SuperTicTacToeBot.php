<?php

declare(strict_types=1);

namespace Dg\Games;

use Dg\Games\Search\AlphaBeta;
use Dg\Games\Search\SearchGame;

/**
 * De bots van Super-Tic-Tac-Toe. Niveau 1 en 2 kijken alleen of ze een klein bord kunnen winnen of
 * blokkeren; vanaf niveau 3 denkt de bot `depth` zetten vooruit, binnen de tijd die hij krijgt. Daarbovenop
 * geldt de gedeelde foutkans (`BotErrors`).
 */
final class SuperTicTacToeBot implements SearchGame
{
    /** @var array<int, int> niveau naar denkdiepte (0: niet vooruitdenken) */
    public const DEPTH = [1 => 0, 2 => 0, 3 => 2, 4 => 2, 5 => 2, 6 => 3, 7 => 4, 8 => 5, 9 => 6, 10 => 40];

    /** Wat een bord waard is: het midden en de hoeken zitten in meer rijen dan de zijkanten. */
    private const WEIGHT = [3, 2, 3, 2, 4, 2, 3, 2, 3];
    private const WON_BOARD = 30;
    private const TWO_BOARDS = 150;
    private const FREE_CHOICE = 25;

    /** @var array<string, int> waarde per klein bord voor speler 0 */
    private array $smallScores = [];

    public function __construct(private readonly float $budgetMs)
    {
    }

    /**
     * @param array<string, mixed> $state
     * @return array{int, int} bord en vakje
     */
    public function move(array $state, int $level, Rng $rng): array
    {
        $level = max(1, min(10, $level));
        $moves = $this->moves($state);
        if (BotErrors::happens($level, $rng)) {
            return $rng->pick($moves);
        }
        if (self::DEPTH[$level] === 0) {
            return $rng->pick($this->winsOrBlocks($state, $moves));
        }

        return (new AlphaBeta($this))->best($state, self::DEPTH[$level], $this->budgetMs, $rng)['move'];
    }

    /**
     * @param array<string, mixed> $state
     * @param non-empty-list<array{int, int}> $moves
     * @return non-empty-list<array{int, int}> de zetten die een klein bord winnen, anders die er een blokkeren, anders alle
     */
    private function winsOrBlocks(array $state, array $moves): array
    {
        foreach ([$state['turn'], 1 - $state['turn']] as $player) {
            $good = array_values(array_filter($moves, static function (array $move) use ($state, $player): bool {
                $small = substr($state['cells'], $move[0] * 9, 9);
                $small[$move[1]] = (string) $player;

                return SuperTicTacToe::hasLine($small, (string) $player);
            }));
            if ($good !== []) {
                return $good;
            }
        }

        return $moves;
    }

    public function moves(mixed $position): array
    {
        $moves = [];
        foreach (SuperTicTacToe::allowedBoards($position) as $board) {
            // Het midden en de hoeken eerst: dat zijn vaak de betere zetten.
            foreach ([4, 0, 2, 6, 8, 1, 3, 5, 7] as $cell) {
                if ($position['cells'][$board * 9 + $cell] === '.') {
                    $moves[] = [$board, $cell];
                }
            }
        }

        return $moves;
    }

    public function play(mixed $position, mixed $move): mixed
    {
        return SuperTicTacToe::place($position, $move[0], $move[1]);
    }

    public function player(mixed $position): int
    {
        return $position['turn'];
    }

    public function isOver(mixed $position): bool
    {
        return SuperTicTacToe::isOver($position);
    }

    public function score(mixed $position): int
    {
        if (SuperTicTacToe::isOver($position)) {
            return match (SuperTicTacToe::winner($position)) {
                0 => self::WIN,
                1 => -self::WIN,
                default => 0,
            };
        }

        $boards = $position['boards'];
        $score = 0;
        for ($board = 0; $board < 9; $board++) {
            $score += self::WEIGHT[$board] * match ($boards[$board]) {
                '0' => self::WON_BOARD,
                '1' => -self::WON_BOARD,
                '=' => 0,
                default => $this->smallScore(substr($position['cells'], $board * 9, 9)),
            };
        }
        $score += self::openTwos($boards) * self::TWO_BOARDS;
        if ($position['forced'] < 0) {
            $score += $position['turn'] === 0 ? self::FREE_CHOICE : -self::FREE_CHOICE;
        }

        return $score;
    }

    /** De waarde van een nog open klein bord: open tweetallen en het midden. */
    private function smallScore(string $cells): int
    {
        return $this->smallScores[$cells] ??= 6 * self::openTwos($cells)
            + ($cells[4] === '0' ? 2 : ($cells[4] === '1' ? -2 : 0));
    }

    /** Rijen met twee van dezelfde speler en een open plek: die van speler 0 min die van speler 1. */
    private static function openTwos(string $nine): int
    {
        $count = 0;
        foreach (SuperTicTacToe::LINES as [$a, $b, $c]) {
            $line = $nine[$a] . $nine[$b] . $nine[$c];
            if ($line === '00.' || $line === '0.0' || $line === '.00') {
                $count++;
            } elseif ($line === '11.' || $line === '1.1' || $line === '.11') {
                $count--;
            }
        }

        return $count;
    }
}
