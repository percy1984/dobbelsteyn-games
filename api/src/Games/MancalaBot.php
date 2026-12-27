<?php

declare(strict_types=1);

namespace Dg\Games;

use Dg\Games\Search\AlphaBeta;
use Dg\Games\Search\SearchGame;

/**
 * De bots van Mancala. Niveau 1 en 2 letten alleen op een extra beurt; vanaf niveau 3 denkt de bot
 * `DEPTH` zetten vooruit (een extra beurt telt als zet), binnen zijn tijd. Daarbovenop geldt de gedeelde
 * foutkans (`BotErrors`).
 */
final class MancalaBot implements SearchGame
{
    /** @var array<int, int> niveau naar denkdiepte (0: niet vooruitdenken) */
    public const DEPTH = [1 => 0, 2 => 0, 3 => 2, 4 => 2, 5 => 2, 6 => 4, 7 => 4, 8 => 6, 9 => 8, 10 => 60];

    /** Een steen in je bak telt zwaarder dan een steen in je kuiltjes. */
    private const STORE = 10;

    public function __construct(private readonly float $budgetMs)
    {
    }

    /** @param array<string, mixed> $state */
    public function move(array $state, int $level, Rng $rng): int
    {
        $level = max(1, min(10, $level));
        $moves = $this->moves($state);
        if (BotErrors::happens($level, $rng)) {
            return $rng->pick($moves);
        }
        if (self::DEPTH[$level] === 0) {
            $again = array_values(array_filter($moves, static fn (int $pit): bool => Mancala::sow($state['board'], $state['turn'], $pit, $state['capture'])['again']));

            return $rng->pick($again === [] ? $moves : $again);
        }

        return (new AlphaBeta($this))->best($state, self::DEPTH[$level], $this->budgetMs, $rng)['move'];
    }

    public function moves(mixed $position): array
    {
        $again = [];
        $rest = [];
        // Van dicht bij de bak naar ver weg; zetten die precies in de bak eindigen eerst.
        for ($pit = Mancala::PITS - 1; $pit >= 0; $pit--) {
            $seeds = $position['board'][$position['turn'] * 7 + $pit];
            if ($seeds % 13 === Mancala::PITS - $pit) {
                $again[] = $pit;
            } elseif ($seeds > 0) {
                $rest[] = $pit;
            }
        }

        return [...$again, ...$rest];
    }

    public function play(mixed $position, mixed $move): mixed
    {
        $sown = Mancala::sow($position['board'], $position['turn'], $move, $position['capture']);

        return [
            'board' => $sown['board'],
            'turn' => $sown['again'] ? $position['turn'] : 1 - $position['turn'],
            'capture' => $position['capture'],
            'over' => $sown['over'],
        ];
    }

    public function player(mixed $position): int
    {
        return $position['turn'];
    }

    public function isOver(mixed $position): bool
    {
        return $position['over'];
    }

    public function score(mixed $position): int
    {
        $board = $position['board'];
        $stores = $board[6] - $board[13];
        if ($position['over']) {
            // Winnen gaat voor alles; daarna liever met veel verschil.
            return $stores + ($stores <=> 0) * self::WIN;
        }

        return self::STORE * $stores + Mancala::inPits($board, 0) - Mancala::inPits($board, 1);
    }
}
