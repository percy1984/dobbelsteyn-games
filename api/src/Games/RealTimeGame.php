<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * Een game waarin de tijd doorloopt, zonder beurten. Er draait geen proces op de achtergrond: bij elke
 * poll en elke zet speelt de game eerst alles na wat sinds de vorige keer gebeurd is (`tick()`). Bots
 * krijgen daarin ook hun kans; `botMove()` gebruikt het platform bij deze games niet.
 */
interface RealTimeGame extends EventedGame
{
    /**
     * Hoe vaak de client tijdens het spel om de stand vraagt.
     *
     * @param array<string, mixed> $state
     */
    public function pollMs(array $state): int;

    /**
     * Is er iets na te spelen? Zo hoeft een poll waarbij niets gebeurt de lobby niet te vergrendelen.
     *
     * @param array<string, mixed> $state
     * @param array<int, int> $bots plaats naar niveau
     * @param array<int, int> $silentMs per mens hoe lang het platform niets van die speler hoorde
     */
    public function isDue(array $state, array $bots, array $silentMs, int $nowMs): bool;

    /**
     * Speelt na wat er tot nu gebeurd is.
     *
     * @param array<string, mixed> $state
     * @param array<int, int> $bots plaats naar niveau
     * @param array<int, int> $silentMs per mens hoe lang het platform niets van die speler hoorde
     */
    public function tick(array $state, array $bots, array $silentMs, Rng $rng, int $nowMs): GameStep;

    /**
     * Zoals `view()`, met de stand van de klok op dit moment.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function viewAt(array $state, int $seatNo, int $nowMs): array;
}
