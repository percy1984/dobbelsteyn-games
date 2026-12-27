<?php

declare(strict_types=1);

namespace Dg\Games;

use Dg\Games\Search\AlphaBeta;
use Dg\Games\Search\SearchGame;

/**
 * De bots van Vuur en IJs. Niveau 1 en 2 winnen als dat in één zet kan en doen verder maar wat; vanaf
 * niveau 3 denkt de bot `DEPTH` zetten vooruit, binnen zijn tijd. Daarbovenop geldt de gedeelde foutkans
 * (`BotErrors`).
 */
final class FireAndIceBot implements SearchGame
{
    /** @var array<int, int> niveau naar denkdiepte (0: niet vooruitdenken) */
    public const DEPTH = [1 => 0, 2 => 0, 3 => 1, 4 => 2, 5 => 2, 6 => 3, 7 => 3, 8 => 3, 9 => 4, 10 => 40];

    private const ISLAND = 40;
    private const TWO_ISLANDS = 60;
    private const TWO_PEGS = 6;

    /** @var array<string, int> open tweetallen per invulling: die van vuur min die van ijs */
    private array $openTwos = [];

    public function __construct(private readonly float $budgetMs)
    {
    }

    /**
     * @param array<string, mixed> $state
     * @return array{int, int} van en naar
     */
    public function move(array $state, int $level, Rng $rng): array
    {
        $level = max(1, min(10, $level));
        $moves = $this->moves($state);
        if (BotErrors::happens($level, $rng)) {
            return $rng->pick($moves);
        }
        if (self::DEPTH[$level] === 0) {
            $wins = array_values(array_filter($moves, static fn (array $move): bool => FireAndIce::winner(FireAndIce::play($state, $move[0], $move[1])['owners']) === $state['turn']));

            return $rng->pick($wins === [] ? $moves : $wins);
        }

        return (new AlphaBeta($this))->best($state, self::DEPTH[$level], $this->budgetMs, $rng)['move'];
    }

    public function moves(mixed $position): array
    {
        return FireAndIce::moves($position['cells'], $position['turn']);
    }

    public function play(mixed $position, mixed $move): mixed
    {
        return FireAndIce::play($position, $move[0], $move[1]);
    }

    public function player(mixed $position): int
    {
        return $position['turn'];
    }

    public function isOver(mixed $position): bool
    {
        return FireAndIce::winner($position['owners']) !== null;
    }

    public function score(mixed $position): int
    {
        $owners = $position['owners'];
        $winner = FireAndIce::winner($owners);
        if ($winner !== null) {
            return $winner === 0 ? self::WIN : -self::WIN;
        }

        $score = self::ISLAND * (substr_count($owners, '0') - substr_count($owners, '1')) + self::TWO_ISLANDS * $this->openTwos($owners);
        for ($island = 0; $island < 7; $island++) {
            if ($owners[$island] === '.') {
                $score += self::TWO_PEGS * $this->openTwos(substr($position['cells'], $island * 7, 7));
            }
        }

        return $score;
    }

    private function openTwos(string $seven): int
    {
        return $this->openTwos[$seven] ??= (static function () use ($seven): int {
            $count = 0;
            foreach (FireAndIce::LINES as [$a, $b, $c]) {
                $line = $seven[$a] . $seven[$b] . $seven[$c];
                if (substr_count($line, '.') === 1) {
                    $count += match (substr_count($line, '0')) {
                        2 => 1,
                        0 => -1,
                        default => 0,
                    };
                }
            }

            return $count;
        })();
    }
}
