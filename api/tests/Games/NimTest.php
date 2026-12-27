<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\InvalidMove;
use Dg\Games\Nim;
use Dg\Games\Rng;

final class NimTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new Nim();
    }

    private function fixed(int ...$values): Rng
    {
        return new Rng(static function (int $min) use (&$values): int {
            return array_shift($values) ?? $min;
        });
    }

    /** @return array<string, mixed> plaats 3 begint */
    private function begin(string $rows = '7-5-3', string $last = 'loses', string $max = 'free'): array
    {
        $game = $this->game();

        return $game->start([3, 7], $game->normalizeSettings(['rows' => $rows, 'last' => $last, 'max' => $max, 'starter' => 'first']), $this->fixed());
    }

    /**
     * Speelt zetten [rij, aantal] om en om, te beginnen met plaats 3.
     *
     * @param array<string, mixed> $state
     * @param list<array{int, int}> $moves
     * @return array<string, mixed>
     */
    private function play(array $state, array $moves): array
    {
        foreach ($moves as [$row, $count]) {
            $seat = $this->game()->activeSeats($state)[0];
            $state = $this->game()->apply($state, $seat, ['type' => 'take', 'row' => $row, 'count' => $count], $this->fixed());
        }

        return $state;
    }

    public function testStarterSettingDecidesWhoBegins(): void
    {
        $game = $this->game();
        $settings = static fn (string $starter): array => $game->normalizeSettings(['starter' => $starter]);

        $this->assertSame([3], $game->activeSeats($game->start([3, 7], $settings('first'), $this->fixed())));
        $this->assertSame([7], $game->activeSeats($game->start([3, 7], $settings('second'), $this->fixed())));
        $this->assertSame([7], $game->activeSeats($game->start([3, 7], $settings('random'), $this->fixed(1))));
    }

    public function testRowsSettingSurvivesJsonAsText(): void
    {
        $game = $this->game();
        $settings = $game->normalizeSettings(json_decode('{"rows":"15"}', true));

        $this->assertSame('15', json_decode(json_encode($settings), true)['rows']);
        $view = $game->view($game->start([3, 7], $settings, $this->fixed()), 3);
        $this->assertSame([15], $view['rows']);
        $this->assertSame(3, $view['maxTake']);
        $this->assertNull($game->view($this->begin(), 3)['maxTake']);
    }

    public function testTakingMatchesPassesTheTurnAndIsVisibleToBoth(): void
    {
        $game = $this->game();
        $state = $this->play($this->begin(), [[0, 4]]);

        $this->assertSame([7], $game->activeSeats($state));
        foreach ([3, 7] as $seat) {
            $view = $game->view($state, $seat);
            $this->assertSame([3, 5, 3], $view['rows']);
            $this->assertSame([7, 5, 3], $view['startRows']);
            $this->assertSame(['seat' => 3, 'row' => 0, 'count' => 4], $view['lastMove']);
            $this->assertSame(7, $view['turnSeat']);
        }
    }

    public function testRejectsIllegalMoves(): void
    {
        $state = $this->play($this->begin(), [[2, 3]]);
        $moves = [
            ['type' => 'take', 'row' => 2, 'count' => 1], // lege rij
            ['type' => 'take', 'row' => 0, 'count' => 0],
            ['type' => 'take', 'row' => 0, 'count' => -1],
            ['type' => 'take', 'row' => 0, 'count' => 8],
            ['type' => 'take', 'row' => 3, 'count' => 1],
            ['type' => 'take', 'row' => -1, 'count' => 1],
            ['type' => 'take', 'row' => '0', 'count' => 1],
            ['type' => 'take', 'row' => 0, 'count' => '1'],
            ['type' => 'take', 'row' => 0],
            ['row' => 0, 'count' => 1],
            [],
        ];

        foreach ($moves as $move) {
            try {
                $this->game()->apply($state, 7, $move, $this->fixed());
                $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
            } catch (InvalidMove) {
                $this->addToAssertionCount(1);
            }
        }

        $this->expectException(InvalidMove::class);
        $this->game()->apply($state, 3, ['type' => 'take', 'row' => 0, 'count' => 1], $this->fixed()); // niet aan de beurt
    }

    public function testAtMostThreePerTurnUnlessChosenOtherwise(): void
    {
        $game = $this->game();
        $default = $game->start([3, 7], $game->normalizeSettings(['starter' => 'first']), $this->fixed());
        $this->assertSame(3, $game->view($default, 3)['maxTake']);
        $this->assertSame([4, 5, 3], $this->play($default, [[0, 3]])['rows']);
        $this->assertSame([0, 5, 3], $this->play($this->begin(), [[0, 7]])['rows'], 'Met `free` mag de hele rij.');

        $this->expectException(InvalidMove::class);
        $this->play($default, [[0, 4]]);
    }

    public function testBotNeverTakesMoreThanTheMaximum(): void
    {
        $game = $this->game();
        $rng = $this->rng(2);
        foreach (range(1, 10) as $level) {
            for ($i = 0; $i < 20; $i++) {
                $this->assertLessThanOrEqual(3, $game->botMove($this->begin('7-5-3', 'loses', '3'), 3, $level, $rng)['count']);
            }
        }
    }

    public function testOneRowAllowsAtMostThreePerTurn(): void
    {
        // Ook met `free`, want `begin()` kiest dat standaard.
        $this->assertSame([12], $this->play($this->begin('15'), [[0, 3]])['rows']);

        $this->expectException(InvalidMove::class);
        $this->play($this->begin('15'), [[0, 4]]);
    }

    public function testWhoeverTakesTheLastMatchLosesOrWins(): void
    {
        $moves = [[0, 7], [1, 5], [2, 3]]; // plaats 3 neemt de laatste

        $loses = $this->play($this->begin(), $moves);
        $this->assertSame(['winners' => [7]], $this->game()->outcome($loses));
        $this->assertSame([], $this->game()->activeSeats($loses));
        $this->assertSame(7, $this->game()->view($loses, 3)['winnerSeat']);
        $this->assertNull($this->game()->view($loses, 3)['turnSeat']);

        $wins = $this->play($this->begin('7-5-3', 'wins'), $moves);
        $this->assertSame(['winners' => [3]], $this->game()->outcome($wins));

        $this->expectException(InvalidMove::class);
        $this->game()->apply($wins, 7, ['type' => 'take', 'row' => 0, 'count' => 1], $this->fixed());
    }

    /** Uitputtend: wat de tegenstander ook doet, niveau 10 wint elke gewonnen stelling. */
    public function testLevelTenWinsFromEveryWinningPosition(): void
    {
        foreach ([['7-5-3', 'free'], ['7-5-3', '3'], ['15', '3']] as [$rows, $max]) {
            foreach (['loses', 'wins'] as $last) {
                $start = $this->begin($rows, $last, $max);
                $winning = 0;
                foreach ($this->positions($start['rows']) as $position) {
                    if (array_sum($position) === 0 || !$this->canWin($position, $start['maxTake'], $last)) {
                        continue;
                    }
                    $winning++;
                    $state = [...$start, 'rows' => $position];
                    $after = $this->game()->apply($state, 3, $this->game()->botMove($state, 3, 10, $this->rng($winning)), $this->fixed());
                    $won = $this->game()->outcome($after) === ['winners' => [3]]
                        || ($this->game()->outcome($after) === null && !$this->canWin($after['rows'], $start['maxTake'], $last));
                    $this->assertTrue($won, "$rows/$max/$last: fout vanuit " . json_encode($position));
                }
                $this->assertGreaterThan(5, $winning);
            }
        }
    }

    /**
     * Onafhankelijke controle met de bekende wiskunde van Nim (de bot rekent zelf alles door).
     *
     * @param list<int> $rows
     */
    private function canWin(array $rows, ?int $maxTake, string $last): bool
    {
        if ($maxTake !== null) {
            // Met een maximum telt van elke rij alleen de rest na deling door (maximum + 1).
            $rows = array_map(static fn (int $n): int => $n % ($maxTake + 1), $rows);
        }
        $xor = array_reduce($rows, static fn (int $carry, int $n): int => $carry ^ $n, 0);

        return $last === 'loses' && max($rows) <= 1 ? $xor === 0 : $xor !== 0;
    }

    /**
     * @param list<int> $max
     * @return list<list<int>>
     */
    private function positions(array $max): array
    {
        $positions = [[]];
        foreach ($max as $size) {
            $next = [];
            foreach ($positions as $position) {
                foreach (range(0, $size) as $n) {
                    $next[] = [...$position, $n];
                }
            }
            $positions = $next;
        }

        return $positions;
    }

    public function testLowLevelTakesAnImmediateWin(): void
    {
        // Eén lucifer overlaten wint als de laatste verliest. De eerste worp (100) is: geen fout.
        $state = [...$this->begin(), 'rows' => [0, 4, 0]];

        $this->assertSame(['type' => 'take', 'row' => 1, 'count' => 3], $this->game()->botMove($state, 3, 1, $this->fixed(100)));
    }

    public function testHigherLevelsWinMoreOften(): void
    {
        $game = $this->game();
        $wins = ['low' => 0, 'high' => 0];
        $rng = $this->rng(4);
        for ($i = 0; $i < 200; $i++) {
            $state = $game->start([3, 7], $game->normalizeSettings([]), $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === 3 ? 2 : 8, $rng), $rng);
            }
            $wins[$game->outcome($state) === ['winners' => [3]] ? 'low' : 'high']++;
        }

        $this->assertGreaterThan(150, $wins['high']);
    }

    public function testBotIsFast(): void
    {
        $start = microtime(true);
        $this->game()->botMove($this->begin(), 3, 10, $this->fixed());

        $this->assertLessThan(0.2, microtime(true) - $start);
    }
}
