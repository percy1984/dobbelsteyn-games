<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * Een spel zonder beurten voor een groep in een ruimte, met momenten waarop niemand mag merken dat een
 * ander iets doet. Het platform zorgt dan voor twee dingen:
 *  - Tijdens een geheim moment hoogt een zet de versie niet op. Dat doet `tick()` met een vast ritme, dus
 *    aan het netwerkverkeer is niet te zien of er iemand wakker is.
 *  - Chatten kan alleen in de lobby, niet tijdens of na het spel.
 */
interface SecretGame extends RealTimeGame
{
    /** @param array<string, mixed> $state */
    public function isSecret(array $state): bool;
}
