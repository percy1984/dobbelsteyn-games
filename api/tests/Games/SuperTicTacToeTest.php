<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\InvalidMove;
use Dg\Games\Rng;
use Dg\Games\Search\AlphaBeta;
use Dg\Games\Search\SearchGame;
use Dg\Games\SuperTicTacToe;
use Dg\Games\SuperTicTacToeBot;

final class SuperTicTacToeTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new SuperTicTacToe(botBudgetMs: 10);
    }

    /** @return array<string, mixed> plaats 3 (X) begint */
    private function begin(string $tie = 'draw'): array
    {
        return $this->game()->start([3, 7], ['starter' => 'first', 'tie' => $tie], $this->rng());
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function place(array $state, int $board, int $cell): array
    {
        return $this->game()->apply($state, $this->game()->activeSeats($state)[0], ['type' => 'place', 'board' => $board, 'cell' => $cell], $this->rng());
    }

    /**
     * Een stelling met de gegeven kleine borden (een tekst van 9 tekens per bordnummer).
     *
     * @param array<int, string> $small
     * @return array<string, mixed>
     */
    private function position(array $small, int $turn = 0, int $forced = -1, string $tie = 'draw'): array
    {
        $state = [...$this->begin($tie), 'turn' => $turn, 'forced' => $forced];
        foreach ($small as $board => $cells) {
            $state['cells'] = substr_replace($state['cells'], $cells, $board * 9, 9);
            $state['boards'][$board] = match (true) {
                SuperTicTacToe::hasLine($cells, '0') => '0',
                SuperTicTacToe::hasLine($cells, '1') => '1',
                !str_contains($cells, '.') => '=',
                default => '.',
            };
        }

        return $state;
    }

    private const X_WON = '000......';
    private const O_WON = '111......';
    private const FULL = '010011101';

    public function testFirstMoveIsFreeAndDecidesTheNextBoard(): void
    {
        $state = $this->begin();
        $this->assertSame(range(0, 8), $this->game()->view($state, 3)['allowedBoards']);

        $state = $this->place($state, 0, 5);
        $view = $this->game()->view($state, 7);

        $this->assertSame([5], $view['allowedBoards']);
        $this->assertSame('X', $view['boards'][0][5]);
        $this->assertSame('O', $view['yourMark']);
        $this->assertSame(['seat' => 3, 'board' => 0, 'cell' => 5], $view['lastMove']);
        $this->assertSame([7], $this->game()->activeSeats($state));
    }

    public function testRejectsIllegalMoves(): void
    {
        $state = $this->place($this->begin(), 4, 4); // O moet in bord 4, vakje 4 is bezet
        $moves = [
            ['type' => 'place', 'board' => 0, 'cell' => 0],
            ['type' => 'place', 'board' => 4, 'cell' => 4],
            ['type' => 'place', 'board' => 4, 'cell' => 9],
            ['type' => 'place', 'board' => 4, 'cell' => -1],
            ['type' => 'place', 'board' => '4', 'cell' => 0],
            ['type' => 'place', 'board' => 4],
            ['board' => 4, 'cell' => 0],
            [],
        ];
        foreach ($moves as $move) {
            try {
                $this->game()->apply($state, 7, $move, $this->rng());
                $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
            } catch (InvalidMove) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testBeingSentToADecidedBoardGivesAFreeChoice(): void
    {
        foreach ([self::X_WON, self::FULL] as $decided) {
            $state = $this->place($this->position([2 => $decided], forced: 0), 0, 2);

            $allowed = $this->game()->view($state, 7)['allowedBoards'];
            $this->assertSame([0, 1, 3, 4, 5, 6, 7, 8], $allowed);
        }
    }

    public function testWinningASmallBoardClosesItEvenIfItSendsToItself(): void
    {
        $state = $this->place($this->position([0 => '.00......'], forced: 0), 0, 0);

        $view = $this->game()->view($state, 3);
        $this->assertSame('X', $view['boardResults'][0]);
        $this->assertNotContains(0, $view['allowedBoards']);
        $this->assertNull($this->game()->outcome($state));
    }

    public function testThreeBoardsInARowWinTheGame(): void
    {
        $state = $this->place($this->position([0 => self::X_WON, 1 => self::X_WON, 2 => '00.......']), 2, 2);

        $this->assertSame(['winners' => [3]], $this->game()->outcome($state));
        $view = $this->game()->view($state, 7);
        $this->assertSame([0, 1, 2], $view['line']);
        $this->assertSame(3, $view['winnerSeat']);
        $this->assertSame([], $view['allowedBoards']);
        $this->assertNull($view['turnSeat']);
        $this->expectException(InvalidMove::class);
        $this->game()->apply($state, 7, ['type' => 'place', 'board' => 5, 'cell' => 0], $this->rng());
    }

    public function testWithoutALineItIsADrawOrMostBoardsWins(): void
    {
        // X heeft 0, 2, 3 en 7; O heeft 1, 4 en 5; 6 is vol. Het laatste vakje van bord 8 beslist niets.
        $small = [
            0 => self::X_WON, 1 => self::O_WON, 2 => self::X_WON,
            3 => self::X_WON, 4 => self::O_WON, 5 => self::O_WON,
            6 => self::FULL, 7 => self::X_WON, 8 => '.10011101',
        ];

        $draw = $this->place($this->position($small), 8, 0);
        $this->assertSame(['winners' => []], $this->game()->outcome($draw));

        $most = $this->place($this->position($small, tie: 'most-boards'), 8, 0);
        $this->assertSame(['winners' => [3]], $this->game()->outcome($most));

        $equal = $this->place($this->position([...$small, 7 => self::FULL], tie: 'most-boards'), 8, 0);
        $this->assertSame(['winners' => []], $this->game()->outcome($equal));
    }

    public function testBotTakesTheWinAndBlocksALoss(): void
    {
        // Speler 0 kan bord 2 en daarmee het spel winnen op vakje 2.
        $win = $this->position([0 => self::X_WON, 1 => self::X_WON, 2 => '00.......'], forced: 2);
        foreach ([3, 6, 10] as $level) {
            $this->assertSame(['type' => 'place', 'board' => 2, 'cell' => 2], $this->game()->botMove($win, 3, $level, $this->noMistakes()));
        }
        // Alleen bord 2 is nog open en speler 0 wint daar: speler 1 moet blokkeren.
        $block = $this->position([
            0 => self::X_WON, 1 => self::X_WON, 2 => '00.......', 3 => self::O_WON, 4 => self::X_WON,
            5 => self::O_WON, 6 => self::O_WON, 7 => self::FULL, 8 => self::FULL,
        ], turn: 1);
        $this->assertSame(['type' => 'place', 'board' => 2, 'cell' => 2], $this->game()->botMove($block, 7, 6, $this->noMistakes()));
        // Niveau 1 wint of blokkeert een klein bord.
        $this->assertSame(2, $this->game()->botMove($block, 7, 1, $this->noMistakes())['cell']);
    }

    public function testHigherLevelsWinMoreOften(): void
    {
        $game = $this->game();
        $rng = $this->rng(3);
        $score = 0;
        for ($i = 0; $i < 12; $i++) {
            $state = $game->start([3, 7], ['starter' => $i % 2 ? 'first' : 'second'], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === 3 ? 2 : 8, $rng), $rng);
            }
            $score += match ($game->outcome($state)['winners']) {
                [7] => 1, [3] => -1, default => 0,
            };
        }
        $this->assertGreaterThanOrEqual(8, $score);
    }

    public function testBotStaysWithinItsTimeBudget(): void
    {
        $start = microtime(true);
        (new SuperTicTacToe(botBudgetMs: 200))->botMove($this->begin(), 3, 10, $this->rng());

        $this->assertLessThan(0.4, microtime(true) - $start);
    }

    /** De slimme zoeker moet precies dezelfde waarde vinden als gewoon alles doorrekenen. */
    public function testSearchFindsTheSameValueAsPlainMinimax(): void
    {
        $bot = new SuperTicTacToeBot(1000);
        $rng = $this->rng(9);
        for ($i = 0; $i < 12; $i++) {
            $state = $this->begin();
            for ($n = 0; $n < 8 + $i * 3 && !SuperTicTacToe::isOver($state); $n++) {
                $state = $bot->play($state, $rng->pick($bot->moves($state)));
            }
            if (SuperTicTacToe::isOver($state) || count($bot->moves($state)) > 20) {
                continue;
            }
            $result = (new AlphaBeta($bot))->best($state, 3, INF, $rng);
            $this->assertSame($this->minimax($bot, $state, $state['turn'], $result['depth'], 0), $result['score']);
        }
    }

    private function minimax(SearchGame $game, mixed $position, int $player, int $depth, int $ply): int
    {
        if ($depth === 0 || $game->isOver($position)) {
            $score = $game->score($position);
            if ($game->isOver($position) && abs($score) >= SearchGame::WIN) {
                $score -= ($score <=> 0) * $ply;
            }

            return $player === 0 ? $score : -$score;
        }
        $scores = array_map(fn (mixed $move): int => $this->minimax($game, $game->play($position, $move), $player, $depth - 1, $ply + 1), $game->moves($position));

        return $game->player($position) === $player ? max($scores) : min($scores);
    }

    private function noMistakes(): Rng
    {
        return new Rng(static fn (int $min, int $max): int => $max);
    }
}
