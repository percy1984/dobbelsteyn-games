<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\FireAndIce;
use Dg\Games\Game;
use Dg\Games\InvalidMove;
use Dg\Games\Rng;

final class FireAndIceTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new FireAndIce(botBudgetMs: 5);
    }

    /** @return array<string, mixed> plaats 3 speelt vuur en begint */
    private function begin(): array
    {
        return $this->game()->start([3, 7], ['starter' => 'first'], $this->rng());
    }

    /**
     * @param array<int, string> $islands eiland naar zeven tekens; de rest is leeg
     * @return array<string, mixed>
     */
    private function position(array $islands, int $turn = 0): array
    {
        $cells = '';
        $owners = '';
        for ($i = 0; $i < 7; $i++) {
            $cells .= $islands[$i] ?? '.......';
            $owners .= FireAndIce::ownerOf($islands[$i] ?? '.......');
        }

        return [...$this->begin(), 'cells' => $cells, 'owners' => $owners, 'turn' => $turn];
    }

    /**
     * @param array<string, mixed> $state
     * @param array{int, int} $from
     * @param array{int, int} $to
     * @return array<string, mixed>
     */
    private function move(array $state, array $from, array $to): array
    {
        return $this->game()->apply($state, $state['players'][$state['turn']], ['type' => 'move', 'from' => $from, 'to' => $to], $this->rng());
    }

    public function testStarterPlaysFireFromTheCentre(): void
    {
        $view = $this->game()->view($this->game()->start([3, 7], ['starter' => 'second'], $this->rng()), 3);

        $this->assertSame(7, $view['fireSeat']);
        $this->assertSame(7, $view['turnSeat']);
        $this->assertSame('fire', $view['islands'][4][4]);
        $this->assertCount(1, array_filter(array_merge(...$view['islands'])));
    }

    public function testMovingLeavesAPegOfTheOpponent(): void
    {
        $state = $this->move($this->begin(), [4, 4], [4, 0]);
        $view = $this->game()->view($state, 3);

        $this->assertSame(['fire', null, null, null, 'ice', null, null], $view['islands'][4]);
        $this->assertSame([7], $this->game()->activeSeats($state));

        // Naar dezelfde plek op een ander eiland.
        $view = $this->game()->view($this->move($state, [4, 4], [2, 4]), 3);
        $this->assertSame('ice', $view['islands'][2][4]);
        $this->assertSame('fire', $view['islands'][4][4]);
        $this->assertSame([4, 4], $view['lastMove']['from']);
    }

    public function testRejectsIllegalMoves(): void
    {
        $state = $this->move($this->begin(), [4, 4], [4, 0]); // ijs is aan de beurt, met een pion op [4, 4]
        $illegal = [
            ['type' => 'move', 'from' => [4, 4], 'to' => [2, 3]], // andere plek op een ander eiland
            ['type' => 'move', 'from' => [4, 0], 'to' => [4, 1]], // pion van de ander
            ['type' => 'move', 'from' => [4, 4], 'to' => [4, 0]], // bezet
            ['type' => 'move', 'from' => [4, 4], 'to' => [4, 4]],
            ['type' => 'move', 'from' => [4, 4], 'to' => [4, 7]],
            ['type' => 'move', 'from' => [4, 4], 'to' => [-1, 4]],
            ['type' => 'move', 'from' => [4, 4], 'to' => ['4', '1']],
            ['type' => 'move', 'from' => [4, 4], 'to' => [4]],
            ['type' => 'move', 'from' => [4, 4], 'to' => ['a' => 4, 'b' => 1]],
            ['type' => 'move', 'from' => [4, 4]],
            ['from' => [4, 4], 'to' => [4, 1]],
            [],
        ];
        foreach ($illegal as $move) {
            try {
                $this->game()->apply($state, 7, $move, $this->rng());
                $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
            } catch (InvalidMove) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testAllSevenLinesControlAnIslandAndWinTheGame(): void
    {
        foreach (FireAndIce::LINES as $line) {
            $seven = '.......';
            foreach ($line as $place) {
                $seven[$place] = '1';
            }
            $this->assertSame('1', FireAndIce::ownerOf($seven));
            $this->assertSame(1, FireAndIce::winner($seven));
        }
        $this->assertSame('.', FireAndIce::ownerOf('01.....'));
        $this->assertSame('.', FireAndIce::ownerOf('.0.0..0'), 'Linksboven, linksonder en onder liggen niet op een lijn.');
    }

    public function testTheLinesFormAPatternWithoutDraws(): void
    {
        // Twee lijnen hebben altijd precies één plek gemeen, dus nooit twee eigenaren.
        foreach (FireAndIce::LINES as $i => $a) {
            foreach (array_slice(FireAndIce::LINES, $i + 1) as $b) {
                $this->assertCount(1, array_intersect($a, $b));
            }
        }
        // Een vol eiland heeft altijd een eigenaar.
        for ($i = 0; $i < 128; $i++) {
            $this->assertNotSame('.', FireAndIce::ownerOf(sprintf('%07b', $i)));
        }
    }

    public function testControlIsGainedAndLost(): void
    {
        $state = $this->move($this->position([1 => '00...0.', 6 => '1......']), [1, 5], [1, 3]);
        $this->assertSame('fire', $this->game()->view($state, 3)['owners'][1]);

        // Vuur haalt later zelf een pion uit de lijn.
        $state = $this->move([...$state, 'turn' => 0], [1, 0], [1, 2]);
        $this->assertNull($this->game()->view($state, 3)['owners'][1]);
    }

    public function testThreeIslandsOnALineWin(): void
    {
        $state = $this->move($this->position([0 => '00.0...', 1 => '00.0...', 3 => '00...0.', 6 => '1......']), [3, 5], [3, 3]);

        $this->assertSame(['winners' => [3]], $this->game()->outcome($state));
        $this->assertSame([0, 1, 3], $this->game()->view($state, 7)['line']);
        $this->assertSame([], $this->game()->activeSeats($state));
        $this->assertNull($state['skipped']);
        $this->expectException(InvalidMove::class);
        $this->move($state, [6, 0], [6, 1]);
    }

    public function testYourOwnMoveCanMakeTheOpponentWin(): void
    {
        // Vuur gaat weg van [3, 3]; daar komt ijs, dat zo zijn derde eiland op een lijn krijgt.
        $state = $this->move($this->position([0 => '11.1...', 1 => '11.1...', 3 => '11.0...']), [3, 3], [3, 4]);

        $this->assertSame(['winners' => [7]], $this->game()->outcome($state));
    }

    public function testASkippedTurnStaysVisibleUntilThatPlayerMoves(): void
    {
        // Na de zet staat de enige pion van ijs op een vol eiland, en is die plek op alle eilanden bezet.
        // De eigenaren staan leeg: het gaat hier om het overslaan, niet om wie er zou winnen.
        $state = $this->position([0 => '0.00000', 1 => '000000.', 2 => '000000.', 3 => '000000.', 4 => '000000.', 5 => '000000.', 6 => '000000.']);
        $state = $this->move([...$state, 'owners' => '.......'], [0, 0], [0, 1]);

        $this->assertSame('1', $state['cells'][0]);
        $this->assertSame([3], $this->game()->activeSeats($state));
        $this->assertSame(7, $this->game()->view($state, 7)['skippedSeat']);

        // Zet vuur nog een keer, dan blijft de melding staan; zet ijs zelf, dan verdwijnt hij.
        $begin = [...$this->begin(), 'skipped' => 7];
        $afterFire = $this->move($begin, [4, 4], [4, 0]);
        $this->assertSame(7, $this->game()->view($afterFire, 7)['skippedSeat']);
        $this->assertNull($this->game()->view($this->move($afterFire, [4, 4], [4, 1]), 7)['skippedSeat']);
    }

    public function testRandomGamesAlwaysEndWithOneWinner(): void
    {
        $rng = $this->rng(4);
        for ($i = 0; $i < 1000; $i++) {
            $state = $this->begin();
            $turns = 0;
            while (FireAndIce::winner($state['owners']) === null) {
                [$from, $to] = $rng->pick(FireAndIce::moves($state['cells'], $state['turn']));
                $state = FireAndIce::play($state, $from, $to);
                $turns++;
            }
            $this->assertLessThanOrEqual(48, $turns);
            $this->assertSame(49 - 1 - $turns, substr_count($state['cells'], '.'));
        }
    }

    public function testBotsTakeAWin(): void
    {
        $state = $this->position([0 => '00.0...', 1 => '00.0...', 3 => '00...0.', 6 => '1......']);
        foreach ([1, 4, 8] as $level) {
            $move = $this->game()->botMove($state, 3, $level, new Rng(static fn (int $min, int $max): int => $max));
            $this->assertSame(['winners' => [3]], $this->game()->outcome($this->game()->apply($state, 3, $move, $this->rng())), "Niveau {$level}");
        }
    }

    public function testHigherLevelsWinMoreOften(): void
    {
        $game = $this->game();
        $rng = $this->rng(6);
        $wins = 0;
        for ($i = 0; $i < 20; $i++) {
            $state = $game->start([3, 7], ['starter' => $i % 2 ? 'first' : 'second'], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === 3 ? 2 : 8, $rng), $rng);
            }
            $wins += $game->outcome($state)['winners'] === [7] ? 1 : 0;
        }
        $this->assertGreaterThanOrEqual(15, $wins);
    }
}
