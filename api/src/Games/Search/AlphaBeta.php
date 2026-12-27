<?php

declare(strict_types=1);

namespace Dg\Games\Search;

use Closure;
use Dg\Games\Rng;

/**
 * Zoekt de beste zet door vooruit te denken (alpha-beta), steeds een zet dieper, tot de gevraagde
 * diepte of tot de tijd op is. Het antwoord is altijd dat van de laatste diepte die helemaal klaar is.
 */
final class AlphaBeta
{
    /** Zo vaak (in stellingen) kijkt de zoeker op de klok. */
    private const NODES_PER_CLOCK_CHECK = 128;

    /** @var Closure(): float tijd in milliseconden */
    private readonly Closure $clock;
    private int $nodes = 0;
    private float $deadline = INF;

    /** @param (Closure(): float)|null $clock voor tests */
    public function __construct(private readonly SearchGame $game, ?Closure $clock = null)
    {
        $this->clock = $clock ?? static fn (): float => hrtime(true) / 1e6;
    }

    /**
     * @param int $maxDepth hoeveel zetten vooruit (minstens 1)
     * @param float $budgetMs hoeveel tijd de zoeker heeft; diepte 1 maakt hij altijd af
     * @return array{move: mixed, score: int, depth: int} de waarde is voor de speler die aan zet is
     */
    public function best(mixed $position, int $maxDepth, float $budgetMs, Rng $rng): array
    {
        // Schudden, zodat de bot bij gelijke zetten niet altijd dezelfde kiest.
        $moves = $rng->shuffle($this->game->moves($position));
        $player = $this->game->player($position);
        $deadline = ($this->clock)() + $budgetMs;
        $best = ['move' => $moves[0], 'score' => 0, 'depth' => 0];

        for ($depth = 1; $depth <= $maxDepth; $depth++) {
            $this->deadline = $depth === 1 ? INF : $deadline;
            try {
                [$move, $score] = $this->searchRoot($position, $moves, $player, $depth);
            } catch (SearchTimeout) {
                break;
            }
            $best = ['move' => $move, 'score' => $score, 'depth' => $depth];
            if (abs($score) >= SearchGame::WIN - 1000 || ($this->clock)() >= $deadline) {
                break;
            }
            // De beste zet van nu als eerste proberen maakt de volgende ronde sneller.
            $moves = [$move, ...array_values(array_filter($moves, static fn (mixed $m): bool => $m !== $move))];
        }

        return $best;
    }

    /**
     * @param list<mixed> $moves
     * @return array{mixed, int}
     */
    private function searchRoot(mixed $position, array $moves, int $player, int $depth): array
    {
        $bestMove = $moves[0];
        $bestScore = -PHP_INT_MAX;
        foreach ($moves as $move) {
            $score = $this->value($this->game->play($position, $move), $player, $depth - 1, $bestScore, PHP_INT_MAX, 1);
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestMove = $move;
            }
        }

        return [$bestMove, $bestScore];
    }

    /** De waarde van een stelling voor `$player`, ook als de ander aan zet is. */
    private function value(mixed $position, int $player, int $depth, int $alpha, int $beta, int $ply): int
    {
        if (++$this->nodes % self::NODES_PER_CLOCK_CHECK === 0 && ($this->clock)() >= $this->deadline) {
            throw new SearchTimeout();
        }

        $over = $this->game->isOver($position);
        if ($over || $depth === 0) {
            $score = $this->game->score($position);
            // Liever snel winnen en laat verliezen.
            if ($over && abs($score) >= SearchGame::WIN) {
                $score -= $score > 0 ? $ply : -$ply;
            }

            return $player === 0 ? $score : -$score;
        }

        $maximize = $this->game->player($position) === $player;
        $best = $maximize ? -PHP_INT_MAX : PHP_INT_MAX;
        foreach ($this->game->moves($position) as $move) {
            $score = $this->value($this->game->play($position, $move), $player, $depth - 1, $alpha, $beta, $ply + 1);
            if ($maximize) {
                $best = max($best, $score);
                $alpha = max($alpha, $best);
            } else {
                $best = min($best, $score);
                $beta = min($beta, $best);
            }
            if ($alpha >= $beta) {
                break;
            }
        }

        return $best;
    }
}
