<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\BattleChess;
use Dg\Games\ChessBoard;
use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;

final class BattleChessTest extends GameContractTestCase
{
    protected function game(): Game
    {
        // Weinig bedenktijd: de tests gaan over de regels.
        return new BattleChess(5.0);
    }

    /** Plaats 1 speelt wit, plaats 2 zwart. @return array<string, mixed> */
    private function begin(string $fen = ChessBoard::START): array
    {
        $state = $this->game()->start([1, 2], ['color' => 'first-white'], $this->rng());

        return [...$state, 'fen' => $fen, 'positions' => [ChessBoard::fromFen($fen)->position() => 1]];
    }

    /**
     * Speelt zetten als `e2e4` of `e7e8q`, om en om.
     *
     * @param array<string, mixed> $state
     */
    private function play(array $state, string $moves): GameStep
    {
        $events = [];
        foreach (explode(' ', $moves) as $move) {
            $step = $this->step($state, $this->game()->activeSeats($state)[0], [
                'type' => 'move', 'from' => substr($move, 0, 2), 'to' => substr($move, 2, 2), ...(strlen($move) > 4 ? ['promotion' => $move[4]] : []),
            ]);
            $state = $step->state;
            array_push($events, ...$step->events);
        }

        return new GameStep($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function step(array $state, int $seat, array $move): GameStep
    {
        return (new BattleChess(5.0))->applyStep($state, $seat, $move, $this->rng(), 0);
    }

    /** @param array<string, mixed> $state */
    private function assertRefused(array $state, int $seat, array $move): void
    {
        try {
            $this->step($state, $seat, $move);
        } catch (InvalidMove) {
            $this->addToAssertionCount(1);

            return;
        }
        $this->fail('Deze zet had geweigerd moeten worden: ' . json_encode($move));
    }

    public function testColourSetting(): void
    {
        $this->assertSame([1, 2], $this->game()->start([1, 2], ['color' => 'first-white'], $this->rng())['players']);
        $this->assertSame([2, 1], $this->game()->start([1, 2], ['color' => 'first-black'], $this->rng())['players']);
    }

    public function testFoolsMate(): void
    {
        $step = $this->play($this->begin(), 'f2f3 e7e5 g2g4 d8h4');
        $this->assertSame(['winners' => [2]], $this->game()->outcome($step->state));
        $this->assertSame(['type' => 'ended', 'reason' => 'checkmate', 'winner' => 2], $step->events[4]);
        $this->assertTrue($step->events[3]['check']);
        $this->assertSame([], $this->game()->activeSeats($step->state));
        $this->assertRefused($step->state, 1, ['type' => 'resign']);
    }

    public function testCaptureIsInTheEventAndTheList(): void
    {
        $step = $this->play($this->begin(), 'e2e4 d7d5 e4d5 d8d5');
        $this->assertSame(['type' => 'moved', 'seat' => 1, 'enPassant' => false, 'piece' => 'p', 'from' => 'e4', 'to' => 'd5', 'captured' => 'p', 'promotion' => null, 'check' => false], $step->events[2]);
        $this->assertSame([['p'], ['p']], $step->state['captured']);
        $this->assertCount(4, $step->state['moves']);
    }

    public function testEnPassantCastlingAndPromotion(): void
    {
        $step = $this->play($this->begin(), 'e2e4 a7a6 e4e5 d7d5 e5d6');
        $this->assertTrue($step->events[4]['enPassant']);
        $this->assertSame('p', $step->events[4]['captured']);
        $this->assertSame('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3', $step->state['fen']);

        $castled = $this->play($this->begin('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1g1 e8c8');
        $this->assertSame('2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2', $castled->state['fen']);

        $pawn = $this->begin('8/P6k/8/8/8/8/8/K7 w - - 0 1');
        // Zonder keuze is een promotie geen geldige zet, en een koning kun je niet kiezen.
        $this->assertRefused($pawn, 1, ['type' => 'move', 'from' => 'a7', 'to' => 'a8']);
        $this->assertRefused($pawn, 1, ['type' => 'move', 'from' => 'a7', 'to' => 'a8', 'promotion' => 'k']);
        $this->assertSame('N7/7k/8/8/8/8/8/K7 b - - 0 1', $this->step($pawn, 1, ['type' => 'move', 'from' => 'a7', 'to' => 'a8', 'promotion' => 'n'])->state['fen']);
        $this->assertSame('r', $this->play($pawn, 'a7a8r')->events[0]['promotion']);
    }

    public function testIllegalMovesAreRefused(): void
    {
        $state = $this->begin();
        foreach ([['e2', 'e5'], ['e7', 'e5'], ['a1', 'a3'], ['e2', null], [['e2'], 'e4'], ['z9', 'e4']] as [$from, $to]) {
            $this->assertRefused($state, 1, ['type' => 'move', 'from' => $from, 'to' => $to]);
        }
        $this->assertRefused($state, 1, ['type' => 'dans']);
        $this->assertRefused($state, 2, ['type' => 'move', 'from' => 'e7', 'to' => 'e5']);
        // Een gepend stuk mag niet weg, en schaak moet opgeheven worden.
        $this->assertRefused($this->begin('4r2k/8/8/8/8/8/4N3/4K3 w - - 0 1'), 1, ['type' => 'move', 'from' => 'e2', 'to' => 'c3']);
        $this->assertRefused($this->begin('4r2k/8/8/8/8/8/8/4K2R w K - 0 1'), 1, ['type' => 'move', 'from' => 'e1', 'to' => 'g1']);
    }

    public function testStalemate(): void
    {
        $step = $this->play($this->begin('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1'), 'f1f7');
        $this->assertSame(['reason' => 'stalemate', 'winner' => null], $step->state['end']);
        $this->assertSame(['winners' => []], $this->game()->outcome($step->state));
    }

    public function testThreefoldRepetition(): void
    {
        $twice = $this->play($this->begin(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
        $this->assertNull($twice->state['end']);
        $this->assertSame('repetition', $this->play($twice->state, 'f6g8')->state['end']['reason']);
        // Na een pionzet begint het tellen opnieuw.
        $this->assertCount(1, $this->play($twice->state, 'e7e5')->state['positions']);
    }

    public function testFiftyMovesAndMateGoesFirst(): void
    {
        $this->assertSame('fifty', $this->play($this->begin('7k/8/8/8/8/8/R7/K7 w - - 99 80'), 'a2b2')->state['end']['reason']);
        $this->assertSame('checkmate', $this->play($this->begin('7k/8/6K1/8/8/8/R7/8 w - - 99 80'), 'a2a8')->state['end']['reason']);
    }

    public function testInsufficientMaterialAfterACapture(): void
    {
        $this->assertSame('insufficient', $this->play($this->begin('7k/8/8/8/8/8/1p6/K7 w - - 0 1'), 'a1b2')->state['end']['reason']);
    }

    public function testResigningIsAFreeMove(): void
    {
        $this->assertTrue($this->game()->isFreeMove($this->begin(), ['type' => 'resign']));
        $this->assertFalse($this->game()->isFreeMove($this->begin(), ['type' => 'move']));
        $step = $this->step($this->begin(), 2, ['type' => 'resign']);
        $this->assertSame(['reason' => 'resigned', 'winner' => 1], $step->state['end']);
        $this->assertRefused($this->begin(), 9, ['type' => 'resign']);
    }

    public function testDrawOffer(): void
    {
        $this->assertRefused($this->begin(), 1, ['type' => 'offerDraw']);
        $state = $this->play($this->begin(), 'e2e4 e7e5')->state;
        $offered = $this->step($state, 1, ['type' => 'offerDraw'])->state;
        $this->assertSame([2], $this->game()->activeSeats($offered));
        $this->assertRefused($offered, 1, ['type' => 'move', 'from' => 'g1', 'to' => 'f3']);
        $this->assertRefused($offered, 2, ['type' => 'answerDraw', 'yes' => 'ja']);
        $this->assertSame([[], 1], [(array) $this->game()->view($offered, 1)['legal'], $this->game()->view($offered, 2)['offerSeat']]);

        $declined = $this->step($offered, 2, ['type' => 'answerDraw', 'yes' => false])->state;
        $this->assertSame([1], $this->game()->activeSeats($declined));
        $this->assertRefused($declined, 1, ['type' => 'offerDraw']);
        $this->assertFalse($this->game()->view($declined, 1)['canOffer']);
        $later = $this->play($declined, 'g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8')->state;
        $this->assertTrue($this->game()->view($later, 1)['canOffer']);

        $this->assertSame(['reason' => 'agreed', 'winner' => null], $this->step($offered, 2, ['type' => 'answerDraw', 'yes' => true])->state['end']);
        // Opgeven kan ook als er een voorstel ligt.
        $this->assertSame('resigned', $this->step($offered, 1, ['type' => 'resign'])->state['end']['reason']);
    }

    public function testBotAnswersADrawOffer(): void
    {
        $losing = [...$this->begin('6qk/8/8/8/8/8/8/K7 w - - 10 60'), 'offer' => 1];
        $this->assertSame(['type' => 'answerDraw', 'yes' => true], $this->game()->botMove($losing, 1, 5, $this->rng()));
        $winning = [...$this->begin('6qk/8/8/8/8/8/8/K7 b - - 10 60'), 'offer' => 0];
        $this->assertSame(['type' => 'answerDraw', 'yes' => false], $this->game()->botMove($winning, 2, 5, $this->rng()));
    }

    public function testViewHasLegalMovesOnlyForThePlayerInTurn(): void
    {
        $view = $this->game()->view($this->begin(), 1);
        $legal = (array) $view['legal'];
        $this->assertCount(10, $legal);
        $this->assertEqualsCanonicalizing(['e3', 'e4'], $legal['e2']);
        $this->assertSame([], (array) $this->game()->view($this->begin(), 2)['legal']);
        // Vier promoties zijn een veld.
        $this->assertSame(['a8'], ((array) $this->game()->view($this->begin('8/P6k/8/8/8/8/8/K7 w - - 0 1'), 1)['legal'])['a7']);
    }

    public function testBookMovesAreLegal(): void
    {
        $book = (new \ReflectionClassConstant(\Dg\Games\ChessBot::class, 'BOOK'))->getValue();
        foreach ($book as $line) {
            $this->assertNull($this->play($this->begin(), $line)->state['end'], $line);
        }
    }

    public function testStrongerBotsWinMoreOften(): void
    {
        $game = new BattleChess(60_000.0);
        foreach ([[1, 4, 10, 7.0], [4, 6, 8, 5.5]] as [$low, $high, $games, $needed]) {
            $rng = $this->rng(3);
            $points = 0.0;
            for ($i = 0; $i < $games; $i++) {
                $state = $game->start([0, 1], ['color' => 'first-white'], $rng);
                for ($move = 0; $move < 160 && $game->outcome($state) === null; $move++) {
                    $seat = $game->activeSeats($state)[0];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === $i % 2 ? $high : $low, $rng), $rng);
                }
                $winners = $game->outcome($state)['winners'] ?? [];
                $points += $winners === [] ? 0.5 : ($winners === [$i % 2] ? 1 : 0);
            }
            $this->assertGreaterThanOrEqual($needed, $points, "niveau $high tegen $low");
        }
    }
}
