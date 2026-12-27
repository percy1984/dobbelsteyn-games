<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\LiveBoard;
use PHPUnit\Framework\TestCase;

/** De regels voor bewegen, botsen en slaan van Schaken zonder beurten, op normale snelheid. */
final class LiveBoardTest extends TestCase
{
    /** @var array<string, int> naam (zoals `Ta1`) naar nummer */
    private array $ids = [];

    /** Zet stukken neer als `w r a1`: kleur, soort, veld. */
    private function board(string ...$pieces): LiveBoard
    {
        $list = [];
        $this->ids = [];
        foreach ($pieces as $piece) {
            [$color, $kind, $square] = explode(' ', $piece);
            $this->ids[$square] = count($list);
            $list[] = LiveBoard::piece($color === 'w' ? 0 : 1, $kind, LiveBoard::square($square));
        }

        return new LiveBoard($list, 0, 0, 0, LiveBoard::SPEEDS['normal']);
    }

    private function go(LiveBoard $board, string $from, string $to): bool
    {
        return $board->order($this->ids[$from], LiveBoard::square($to));
    }

    /** Waar het stuk dat op `$from` begon nu stilstaat, `...` als het onderweg is of null als het geslagen is. */
    private function where(LiveBoard $board, string $from): ?string
    {
        $piece = $board->pieces[$this->ids[$from]] ?? null;

        return $piece === null ? null : ($piece['order'] === null ? LiveBoard::name($piece['square']) : '...');
    }

    /** @return list<string> */
    private function targets(LiveBoard $board, string $from): array
    {
        $names = array_map(LiveBoard::name(...), array_keys($board->targets($this->ids[$from])));
        sort($names);

        return $names;
    }

    private const KINGS = ['w k h1', 'b k h8'];

    public function testSlidingTakesOneSecondPerSquareAndThenRests(): void
    {
        $board = $this->board('w r a1', ...self::KINGS);
        $this->assertTrue($this->go($board, 'a1', 'a6'));
        $this->assertFalse($this->go($board, 'a1', 'a2'), 'Een stuk dat onderweg is krijgt geen nieuwe opdracht.');
        $board->advance(4999);
        $this->assertSame('...', $this->where($board, 'a1'));
        $board->advance(5000);
        $this->assertSame('a6', $this->where($board, 'a1'));
        $board->advance(7999);
        $this->assertFalse($this->go($board, 'a1', 'a5'));
        $board->advance(8000);
        $this->assertTrue($this->go($board, 'a1', 'a5'));
    }

    public function testKnightTakesTwoSeconds(): void
    {
        $board = $this->board('w n b1', 'w p b2', ...self::KINGS);
        $this->go($board, 'b1', 'c3');
        $board->advance(1999);
        $this->assertSame('...', $this->where($board, 'b1'));
        $board->advance(2000);
        $this->assertSame('c3', $this->where($board, 'b1'));
    }

    public function testTargetsOnlyLookAtHowThePieceMoves(): void
    {
        $board = $this->board('w r a1', 'w p a2', 'b p b3', 'w b c1', 'w n g1', ...self::KINGS);
        $this->assertContains('a8', $this->targets($board, 'a1'));
        $this->assertSame(['a3', 'a4', 'b3'], $this->targets($board, 'a2'));
        $this->assertSame(['a3', 'b2', 'd2', 'e3', 'f4', 'g5', 'h6'], $this->targets($board, 'c1'));
        $this->assertSame(['e2', 'f3', 'h3'], $this->targets($board, 'g1'));
        $this->assertFalse($this->go($board, 'a1', 'b2'));
    }

    public function testPawnMovesTwoOnlyTheFirstTime(): void
    {
        $board = $this->board('w p e2', ...self::KINGS);
        $this->go($board, 'e2', 'e3');
        $board->advance(4000);
        $this->assertSame(['e4'], $this->targets($board, 'e2'));
    }

    public function testArrivingCapturesAStandingEnemyAlsoInItsRest(): void
    {
        $board = $this->board('w r a1', 'b n b8', ...self::KINGS);
        $this->go($board, 'b8', 'a6');
        $this->go($board, 'a1', 'a6');
        $board->advance(5000);
        $this->assertSame(['a6', null], [$this->where($board, 'a1'), $this->where($board, 'b8')]);
        $this->assertSame(4500, $board->lastCapture);
    }

    public function testCapturingOnTheWayStopsThere(): void
    {
        $board = $this->board('w r a1', 'b p a4', ...self::KINGS);
        $this->go($board, 'a1', 'a8');
        $board->advance(2499);
        $this->assertNotNull($this->where($board, 'a4'));
        $board->advance(2500);
        $this->assertNull($this->where($board, 'a4'));
        $this->assertSame('...', $this->where($board, 'a1'));
        $board->advance(3000);
        $this->assertSame('a4', $this->where($board, 'a1'));
        $this->assertSame(6000, $board->pieces[$this->ids['a1']]['readyAt']);
    }

    public function testWhoLeftFirstWinsACollision(): void
    {
        // Elkaar tegemoet op dezelfde lijn.
        $board = $this->board('w r a1', 'b r a8', ...self::KINGS);
        $this->go($board, 'a1', 'a8');
        $board->advance(100);
        $this->go($board, 'a8', 'a1');
        $board->advance(7000);
        $this->assertSame(['a8', null], [$this->where($board, 'a1'), $this->where($board, 'a8')]);

        $board = $this->board('w r a1', 'b r a8', ...self::KINGS);
        $this->go($board, 'a8', 'a1');
        $board->advance(100);
        $this->go($board, 'a1', 'a8');
        $board->advance(7000);
        $this->assertSame([null, 'a1'], [$this->where($board, 'a1'), $this->where($board, 'a8')]);
    }

    public function testSwappingAdjacentSquaresCollides(): void
    {
        $board = $this->board('w r a1', 'b r a2', ...self::KINGS);
        $this->go($board, 'a2', 'a1');
        $this->go($board, 'a1', 'a2');
        $board->advance(1000);
        $this->assertSame([null, 'a1'], [$this->where($board, 'a1'), $this->where($board, 'a2')]);
    }

    public function testPiecesThatPassAtDifferentTimesDoNotMeet(): void
    {
        $board = $this->board('w r a4', 'b r d1', ...self::KINGS);
        $this->go($board, 'a4', 'h4');
        $board->advance(3000);
        // De witte toren verlaat d4 na 3,5 seconde, de zwarte komt daar pas na 5,5 seconde.
        $this->go($board, 'd1', 'd8');
        $board->advance(12_000);
        $this->assertSame(['h4', 'd8'], [$this->where($board, 'a4'), $this->where($board, 'd1')]);
    }

    public function testStraightPawnStopsBeforeAStandingEnemy(): void
    {
        $board = $this->board('w p e2', 'b n e4', ...self::KINGS);
        $this->go($board, 'e2', 'e4');
        $board->advance(2000);
        $this->assertSame(['e3', 'e4'], [$this->where($board, 'e2'), $this->where($board, 'e4')]);
        $this->assertSame(4500, $board->pieces[$this->ids['e2']]['readyAt']);
    }

    public function testStraightPawnFollowsTheCollisionRuleForMovingPieces(): void
    {
        // De pion vertrok eerst en komt e4 binnen terwijl de toren daar rijdt.
        $board = $this->board('w p e2', 'b r d4', ...self::KINGS);
        $this->go($board, 'e2', 'e4');
        $board->advance(900);
        $this->go($board, 'd4', 'h4');
        $board->advance(6000);
        $this->assertSame(['e4', null], [$this->where($board, 'e2'), $this->where($board, 'd4')]);

        // De toren vertrok eerst: dan gaat de pion eraan.
        $board = $this->board('w p e2', 'b r b4', ...self::KINGS);
        $this->go($board, 'b4', 'h4');
        $board->advance(1200);
        $this->go($board, 'e2', 'e4');
        $board->advance(9000);
        $this->assertSame([null, 'h4'], [$this->where($board, 'e2'), $this->where($board, 'b4')]);
    }

    public function testDiagonalPawnFinishesItsMoveWhenTheEnemyIsGone(): void
    {
        $board = $this->board('w p e4', 'b r d5', ...self::KINGS);
        $this->go($board, 'd5', 'd8');
        $this->go($board, 'e4', 'd5');
        $board->advance(1000);
        $this->assertSame('d5', $this->where($board, 'e4'));
        $board->advance(3000);
        $this->assertSame('d8', $this->where($board, 'd5'));
    }

    public function testOwnPieceInTheWayStopsBeforeIt(): void
    {
        $board = $this->board('w r a1', 'w p a4', ...self::KINGS);
        $this->go($board, 'a1', 'a8');
        $board->advance(3000);
        $this->assertSame(['a3', 'a4'], [$this->where($board, 'a1'), $this->where($board, 'a4')]);

        // Op tijd weggehaald: dan gaat het door.
        $board = $this->board('w r a1', 'w n a3', ...self::KINGS);
        $this->go($board, 'a1', 'a8');
        $this->go($board, 'a3', 'b5');
        $board->advance(7000);
        $this->assertSame('a8', $this->where($board, 'a1'));
    }

    public function testClosestOwnPieceGetsTheSquare(): void
    {
        $board = $this->board('w r a4', 'w r e1', ...self::KINGS);
        $this->go($board, 'a4', 'e4');
        $this->go($board, 'e1', 'e4');
        $board->advance(5000);
        $this->assertSame(['d4', 'e4'], [$this->where($board, 'a4'), $this->where($board, 'e1')]);
    }

    public function testOwnMovingPiecesCross(): void
    {
        $board = $this->board('w r a4', 'w r d1', ...self::KINGS);
        $this->go($board, 'a4', 'g4');
        $this->go($board, 'd1', 'd8');
        $board->advance(8000);
        $this->assertSame(['g4', 'd8'], [$this->where($board, 'a4'), $this->where($board, 'd1')]);
    }

    public function testKnightFliesOverAndCapturesEverythingWhereItLands(): void
    {
        $board = $this->board('w n b1', 'w p c3', 'b r a2', ...self::KINGS);
        $this->go($board, 'b1', 'c3');
        // Onderweg staat het paard nergens: de toren rijdt eronderdoor.
        $this->go($board, 'a2', 'b2');
        $board->advance(2000);
        $this->assertSame(['c3', null, 'b2'], [$this->where($board, 'b1'), $this->where($board, 'c3'), $this->where($board, 'a2')]);

        // Ook een stuk dat net langskomt.
        $board = $this->board('w n b1', 'b r c5', ...self::KINGS);
        $this->go($board, 'c5', 'c1');
        $this->go($board, 'b1', 'c3');
        $board->advance(2000);
        $this->assertNull($this->where($board, 'c5'));
    }

    public function testCastlingOnBothSides(): void
    {
        $board = $this->board('w k e1', 'w r h1', 'w r a1', 'b k e8', 'b r a8');
        $this->assertContains('g1', $this->targets($board, 'e1'));
        $this->go($board, 'e1', 'g1');
        $this->go($board, 'e8', 'c8');
        $board->advance(3000);
        $this->assertSame(['g1', 'f1'], [$this->where($board, 'e1'), $this->where($board, 'h1')]);
        $this->assertSame(['c8', 'd8'], [$this->where($board, 'e8'), $this->where($board, 'a8')]);
        $this->assertGreaterThan(3000, $board->pieces[$this->ids['h1']]['readyAt']);
    }

    public function testCastlingNeedsAnEmptyRankAndFreshPieces(): void
    {
        $this->assertNotContains('c1', $this->targets($this->board('w k e1', 'w r a1', 'b n b1', 'b k h8'), 'e1'));
        // Ook een stuk dat net over de rij beweegt houdt het tegen.
        $board = $this->board('w k e1', 'w r h1', 'b r g3', 'b k h8');
        $this->go($board, 'g3', 'g1');
        $board->advance(1600);
        $this->assertNotContains('g1', $this->targets($board, 'e1'));

        $board = $this->board('w k e1', 'w r h1', 'b k h8');
        $this->go($board, 'h1', 'h2');
        $board->advance(4000);
        $this->go($board, 'h1', 'h1');
        $board->advance(9000);
        $this->assertSame('h1', $this->where($board, 'h1'));
        $this->assertNotContains('g1', $this->targets($board, 'e1'));
    }

    public function testCastlingIsBrokenByAnOwnPiece(): void
    {
        $board = $this->board('w k e1', 'w r h1', 'w n h3', 'b k h8');
        // Het paard landt op g1 na twee seconden; de koning rokeert een seconde later dan het paard vertrok.
        $this->go($board, 'h3', 'g1');
        $board->advance(1000);
        $this->go($board, 'e1', 'g1');
        $board->advance(5000);
        $this->assertSame('g1', $this->where($board, 'h3'));
        $this->assertSame('f1', $this->where($board, 'e1'));
        // De toren was g1 al voorbij; een veld kan maar een stuk hebben.
        $this->assertNotContains($this->where($board, 'h1'), ['f1', 'g1', '...']);
    }

    public function testPromotionIsAlwaysAQueen(): void
    {
        $board = $this->board('b p a2', ...self::KINGS);
        $board->pieces[$this->ids['a2']]['moved'] = true;
        $this->go($board, 'a2', 'a1');
        $board->advance(1000);
        $this->assertSame('q', $board->pieces[$this->ids['a2']]['kind']);
        $this->assertSame(4000, $board->pieces[$this->ids['a2']]['readyAt']);
    }

    public function testCapturingAKingStopsTheTime(): void
    {
        $board = $this->board('w r h2', 'w k a1', 'b k h8');
        $this->go($board, 'h2', 'h8');
        $this->assertTrue($board->advance(60_000));
        $this->assertSame(5500, $board->time);
        $this->assertSame(1, $board->kings());
    }

    /** Hoe vaak er tussendoor gekeken wordt maakt niets uit. */
    public function testTheResultDoesNotDependOnTheNumberOfPolls(): void
    {
        $results = [];
        foreach ([1, 7, 500, 20_000] as $poll) {
            mt_srand(5);
            $board = LiveBoard::initial(LiveBoard::SPEEDS['normal']);
            for ($order = 1; $order <= 60; $order++) {
                while ($board->time < $order * 400 && !$board->advance(min($order * 400, $board->time + $poll))) {
                    continue;
                }
                $id = mt_rand(0, 31);
                $targets = isset($board->pieces[$id]) ? array_keys($board->targets($id)) : [];
                if ($targets !== []) {
                    $board->order($id, $targets[mt_rand(0, count($targets) - 1)]);
                }
            }
            $results[] = [$board->pieces, $board->log];
        }
        $this->assertSame($results[0], $results[1]);
        $this->assertSame($results[0], $results[2]);
        $this->assertSame($results[0], $results[3]);
    }

    public function testNeverTwoStandingPiecesOnASquare(): void
    {
        mt_srand(9);
        for ($game = 0; $game < 30; $game++) {
            $board = LiveBoard::initial(LiveBoard::SPEEDS['fast']);
            for ($i = 1; $i < 400 && !$board->advance($i * 90); $i++) {
                $id = mt_rand(0, 31);
                $targets = isset($board->pieces[$id]) ? array_keys($board->targets($id)) : [];
                if ($targets !== []) {
                    $board->order($id, $targets[mt_rand(0, count($targets) - 1)]);
                }
                $squares = array_column(array_filter($board->pieces, static fn (array $piece): bool => $piece['order'] === null), 'square');
                $this->assertSame(count($squares), count(array_unique($squares)));
            }
        }
    }

    public function testTracksPredictWhatHappens(): void
    {
        $board = $this->board('w r a1', 'w p a4', 'w p c7', 'w r b1', 'b n b5', ...self::KINGS);
        $board->pieces[$this->ids['c7']]['moved'] = true;
        $this->go($board, 'a1', 'a8');
        $this->go($board, 'c7', 'c8');
        $this->go($board, 'b1', 'b8');
        $tracks = $board->tracks();
        // Komt voor de eigen pion tot stilstand, en gaat een half veld terug.
        $this->assertEquals([[0, 0, 0], [2500, 0, 2.5], [2650, 0, 2]], $tracks[$this->ids['a1']]['frames']);
        $this->assertSame([2500, 5500], [$tracks[$this->ids['a1']]['readyFrom'], $tracks[$this->ids['a1']]['readyAt']]);
        $this->assertSame(1000, $tracks[$this->ids['c7']]['queenAt']);
        $this->assertSame(3500, $tracks[$this->ids['b5']]['goneAt']);
        $this->assertEquals([[0, 1, 0], [4000, 1, 4]], $tracks[$this->ids['b1']]['frames']);
        // Het bord zelf is niet veranderd.
        $this->assertSame(0, $board->time);
    }

    public function testTracksStopWhereAMovingPieceIsCaptured(): void
    {
        $board = $this->board('w r a1', 'b r a8', ...self::KINGS);
        $this->go($board, 'a1', 'a8');
        $this->go($board, 'a8', 'a1');
        $track = $board->tracks()[$this->ids['a8']];
        $this->assertSame(3500, $track['goneAt']);
        $this->assertEquals([[0, 0, 7], [3500, 0, 3.5]], $track['frames']);
    }
}
