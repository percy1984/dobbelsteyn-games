<?php

declare(strict_types=1);

namespace Dg\Games;

/** De keuzes van een bot in Wolvenuur. Gebruikt alleen wat die speler zelf kan weten. */
final class WolvenuurBot
{
    /**
     * @param array<string, mixed> $state
     * @param non-empty-list<int> $targets
     */
    public static function night(array $state, int $seat, int $level, array $targets, Rng $rng): int
    {
        if ($state['roles'][$seat] === 'stargazer' && $rng->int(1, 10) <= $level) {
            return self::highest($targets, static fn (int $target): int => ($state['suspicion'][$target] ?? 0) * 3 + $rng->int(0, 2));
        }

        return $rng->pick($targets);
    }

    /**
     * @param array<string, mixed> $state
     * @param non-empty-list<int> $targets
     */
    public static function vote(array $state, int $seat, int $level, array $targets, Rng $rng): int
    {
        $role = $state['roles'][$seat];
        $isWolf = Wolvenuur::team($role) === 'wolves';
        // Een wolf stemt nooit per ongeluk op een andere wolf.
        $others = $isWolf
            ? array_values(array_filter($targets, static fn (int $target): bool => Wolvenuur::team($state['roles'][$target]) !== 'wolves'))
            : $targets;
        $targets = $others === [] ? $targets : $others;
        if ($role === 'wisp' || $rng->int(1, 10) > $level) {
            return $rng->pick($targets);
        }
        $seen = $role === 'stargazer' ? ($state['learned'][$seat] ?? []) : [];

        return self::highest($targets, static function (int $target) use ($state, $seen, $rng): int {
            $known = isset($seen[$target]) ? ($seen[$target] ? 100 : -20) : 0;

            return $known + ($state['suspicion'][$target] ?? 0) * 3 + $rng->int(0, 4);
        });
    }

    /**
     * @param non-empty-list<int> $targets
     * @param callable(int): int $score
     */
    private static function highest(array $targets, callable $score): int
    {
        $best = $targets[0];
        $top = PHP_INT_MIN;
        foreach ($targets as $target) {
            $value = $score($target);
            if ($value > $top) {
                [$best, $top] = [$target, $value];
            }
        }

        return $best;
    }
}
