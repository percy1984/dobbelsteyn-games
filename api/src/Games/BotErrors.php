<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De gedeelde foutkans van de botniveaus: hoe vaak een bot een willekeurige (maar geldige) zet doet.
 * Dezelfde reeks als bij 31-en (`ThirtyOneBot::PROFILES`), zodat een niveau in elke game ongeveer
 * even slordig is.
 */
final class BotErrors
{
    /** @var array<int, int> niveau naar foutkans in procenten */
    public const PERCENT = [1 => 60, 2 => 45, 3 => 35, 4 => 25, 5 => 18, 6 => 12, 7 => 8, 8 => 4, 9 => 2, 10 => 0];

    /** Maakt een bot van dit niveau nu een fout? */
    public static function happens(int $level, Rng $rng): bool
    {
        return $rng->int(1, 100) <= self::PERCENT[max(1, min(10, $level))];
    }
}
