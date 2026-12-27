<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * Optioneel: een game waarvan het maximum aantal spelers van de instellingen afhangt. Het platform past
 * het maximum van de lobby aan zodra de instellingen wijzigen. `maxPlayers()` blijft het hoogste maximum.
 */
interface PlayerLimits
{
    /** @param array<string, string> $settings genormaliseerde instellingen */
    public function maxPlayersFor(array $settings): int;
}
