<?php

declare(strict_types=1);

namespace Dg\Games\Search;

/**
 * Een spel voor twee spelers (0 en 1) met open informatie, zoals `AlphaBeta` het doorrekent. De vorm
 * van een stelling en een zet bepaalt de game zelf; houd ze klein, want er komen er duizenden langs.
 */
interface SearchGame
{
    /** Een stelling met minstens deze waarde is gewonnen. */
    public const WIN = 1_000_000;

    /**
     * De geldige zetten, liefst de kansrijke eerst (dan rekent de zoeker sneller).
     *
     * @return list<mixed>
     */
    public function moves(mixed $position): array;

    /** De stelling na een zet; de oude blijft zoals hij is. */
    public function play(mixed $position, mixed $move): mixed;

    /** Wie er aan zet is. Hoeft niet om en om: bij Mancala mag je soms nog een keer. */
    public function player(mixed $position): int;

    public function isOver(mixed $position): bool;

    /** De waarde voor speler 0 (voor speler 1 is het precies het omgekeerde). */
    public function score(mixed $position): int;
}
