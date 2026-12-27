<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\ChessBoard;
use Dg\Games\ChessSearch;
use Dg\Games\Rng;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ChessBoardTest extends TestCase
{
    private static function perft(ChessBoard $board, int $depth): int
    {
        $count = 0;
        foreach ($board->pseudoMoves() as $move) {
            if ($board->make($move)) {
                $count += $depth === 1 ? 1 : self::perft($board, $depth - 1);
                $board->unmake();
            }
        }

        return $count;
    }

    /** @return array<string, array{string, int, int}> bekende aantallen uit de schaakprogrammering ("perft") */
    public static function positions(): array
    {
        return [
            'beginstand' => [ChessBoard::START, 4, 197281],
            'rokades en penningen' => ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
            'en passant legt de koning bloot' => ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
            'promoties' => ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
            'slaan op de achterste rij' => ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
            'middenspel' => ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890],
        ];
    }

    #[DataProvider('positions')]
    public function testMoveCounts(string $fen, int $depth, int $expected): void
    {
        $board = ChessBoard::fromFen($fen);
        $this->assertSame($expected, self::perft($board, $depth));
        // Alle zetten zijn precies teruggenomen.
        $this->assertSame($fen, $board->toFen());
    }

    public function testEnPassantOnlyCountsWhenPossible(): void
    {
        $board = ChessBoard::fromFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
        $board->make(ChessBoard::square('e2') | ChessBoard::square('e4') << 7);
        $this->assertStringEndsWith(' b - -', $board->position());
        $board = ChessBoard::fromFen('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
        $board->make(ChessBoard::square('e2') | ChessBoard::square('e4') << 7);
        $this->assertStringEndsWith(' b - e3', $board->position());
    }

    public function testInsufficientMaterial(): void
    {
        foreach (['4k3/8/8/8/8/8/8/4K3' => true, '4k3/8/8/8/8/8/8/3NK3' => true, '4k3/8/8/8/8/8/8/3BK3' => true, '4kb2/8/8/8/8/8/8/2B1K3' => true,
            '4k1b1/8/8/8/8/8/8/2B1K3' => false, '4k3/8/8/8/8/8/8/2NNK3' => false, '4k3/8/8/8/8/8/8/2BNK3' => false, '4k3/8/8/8/8/8/4P3/4K3' => false, '4k3/8/8/8/8/8/8/3RK3' => false] as $pieces => $expected) {
            $this->assertSame($expected, ChessBoard::fromFen("$pieces w - - 0 1")->isInsufficient(), $pieces);
        }
    }

    public function testSearchFindsMate(): void
    {
        $rng = new Rng(static fn (int $min, int $max): int => $min);
        foreach (['r1bq2r1/b4pk1/p1pp1p2/1p2pP2/1P2P1PB/3P4/1PPQ2P1/R3K2R w - - 0 1' => 'd2h6', '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1' => 'e1e8', '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 99 80' => 'e1e8', '4r1k1/8/8/8/8/8/5PPP/6K1 b - - 0 1' => 'e8e1'] as $fen => $expected) {
            $board = ChessBoard::fromFen($fen);
            $found = (new ChessSearch($board))->search(4, 60_000, true, [], $rng);
            $move = $found['moves'][0][0];
            $this->assertSame($expected, ChessBoard::name(ChessBoard::from($move)) . ChessBoard::name(ChessBoard::to($move)));
            $this->assertGreaterThan(ChessSearch::MATE - 10, $found['moves'][0][1]);
            $this->assertSame($fen, $board->toFen());
        }
    }

    public function testSearchStopsWhenTimeIsUp(): void
    {
        $now = 0.0;
        $clock = static function () use (&$now): float {
            return $now += 10.0;
        };
        $board = ChessBoard::fromFen(ChessBoard::START);
        $found = (new ChessSearch($board, $clock))->search(50, 200.0, true, [], new Rng(static fn (int $min, int $max): int => $min));
        $this->assertGreaterThanOrEqual(1, $found['depth']);
        $this->assertLessThan(6, $found['depth']);
        $this->assertCount(20, $found['moves']);
        $this->assertSame(ChessBoard::START, $board->toFen());
    }

    public function testEvaluationIsSymmetric(): void
    {
        $white = ChessBoard::fromFen('r3k3/8/8/8/3P4/8/8/4K2N w - - 0 1');
        $black = ChessBoard::fromFen('4k2n/8/8/3p4/8/8/8/R3K3 b - - 0 1');
        $this->assertSame((new ChessSearch($white))->evaluate(), (new ChessSearch($black))->evaluate());
    }
}
