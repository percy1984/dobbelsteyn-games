<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/** Alle games die op de server gespeeld kunnen worden. */
final class GameRegistry
{
    /** @var array<string, Game> */
    private array $games = [];

    /** @param list<Game> $games */
    public function __construct(array $games)
    {
        foreach ($games as $game) {
            $this->games[$game->slug()] = $game;
        }
    }

    /** Het productieregister. Een nieuwe game voeg je hier toe zodra de regels gebouwd zijn. */
    public static function default(): self
    {
        return new self([
            new TicTacToe(),
            new ThirtyOne(),
            new Nim(),
            new SuperTicTacToe(),
            new Mancala(),
            new FireAndIce(),
            new SixthCard(),
            new SmallHearts(),
            new CourtMail(),
            new BluffPoker(),
            new Maxxen(),
            new Canasta('1v1'),
            new Canasta('1v1v1'),
            new Canasta('2v2'),
            new BattleChess(),
            new LiveChess(),
            new CityCrown(),
            new PandaGarden(),
            new Commander(),
            new Wolvenuur(),
            new Jokeren(),
        ]);
    }

    public function has(string $slug): bool
    {
        return isset($this->games[$slug]);
    }

    public function get(string $slug): Game
    {
        return $this->games[$slug] ?? throw new InvalidArgumentException("Onbekende game: $slug");
    }

    /** @return list<string> */
    public function slugs(): array
    {
        return array_keys($this->games);
    }
}
