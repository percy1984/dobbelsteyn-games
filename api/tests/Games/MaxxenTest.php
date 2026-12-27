<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;
use Dg\Games\Maxxen;
use Dg\Games\MaxxenOdds;
use Dg\Games\Rng;

final class MaxxenTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new Maxxen();
    }

    private function dice(int ...$values): Rng
    {
        return new Rng(static function () use (&$values): int {
            return array_shift($values) ?? throw new \LogicException('Meer worpen dan verwacht.');
        });
    }

    /**
     * Plaats 1 begint.
     *
     * @param array<string, mixed> $settings
     * @return array<string, mixed>
     */
    private function begin(int $count = 3, array $settings = []): array
    {
        return $this->game()->start(range(1, $count), $settings, $this->dice(0));
    }

    /**
     * Speelt zetten: een worp als [a, b], of 'stop'.
     *
     * @param array<string, mixed> $state
     * @param list<list<int>|string> $moves
     */
    private function play(array $state, array $moves): GameStep
    {
        $events = [];
        foreach ($moves as $move) {
            $seat = $this->game()->activeSeats($state)[0];
            $step = (new Maxxen())->applyStep($state, $seat, ['type' => is_array($move) ? 'throw' : $move], $this->dice(...(is_array($move) ? $move : [])), 0);
            $state = $step->state;
            array_push($events, ...$step->events);
        }

        return new GameStep($state, $events);
    }

    public function testRankingOfAllThrows(): void
    {
        $this->assertSame(
            [31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65, 100, 200, 300, 400, 500, 600, 1000],
            array_keys(MaxxenOdds::chances())
        );
        $this->assertSame(36, array_sum(MaxxenOdds::chances()));
        $this->assertSame([53, 53, 400, 100, 1000, 1000], [
            Maxxen::score(3, 5), Maxxen::score(5, 3), Maxxen::score(4, 4), Maxxen::score(1, 1), Maxxen::score(2, 1), Maxxen::score(1, 2),
        ]);
    }

    public function testStarterDecidesTheNumberOfThrows(): void
    {
        $state = $this->begin();
        try {
            $this->play($state, ['stop']);
            $this->fail('Eerst gooien.');
        } catch (InvalidMove) {
        }
        $this->assertFalse($this->game()->view($state, 1)['canStop']);
        $this->assertFalse($this->game()->view($state, 1)['limitFixed']);

        $state = $this->play($state, [[3, 1], [6, 5], 'stop'])->state;
        $view = $this->game()->view($state, 2);
        $this->assertSame([2, true, 2], [$view['limit'], $view['limitFixed'], $view['turnSeat']]);
        $this->assertSame([65, 2], [$view['players'][0]['score'], $view['players'][0]['throws']]);

        // De laatste worp telt, ook als die lager is, en na het maximum is de beurt vanzelf klaar.
        $step = $this->play($state, [[6, 6], [4, 1]]);
        $this->assertSame([true, 41], [$step->events[1]['done'], $step->state['scores'][1]]);
        $this->assertSame([3], $this->game()->activeSeats($step->state));

        // Drie worpen is het maximum voor de beginner.
        $this->assertSame([2], $this->game()->activeSeats($this->play($this->begin(), [[3, 1], [3, 1], [3, 1]])->state));
    }

    public function testLowestLosesALifeAndStarts(): void
    {
        $step = $this->play($this->begin(), [[6, 5], 'stop', [4, 1], [5, 4]]);

        $this->assertSame([6, 5, 6], $step->state['lives']);
        $this->assertSame([2], $this->game()->activeSeats($step->state));
        $this->assertSame(2, $step->state['round']);
        $lost = $step->events[4];
        $this->assertSame(['type' => 'lost', 'seat' => 2, 'loss' => 1, 'lives' => 5, 'mexes' => 0], $lost);
        $this->assertSame(['type' => 'roundStarted', 'round' => 2, 'starter' => 2], $step->events[5]);
        $this->assertSame([null, null, null], $step->state['scores']);
    }

    public function testMexCostsTwoLivesEach(): void
    {
        $moves = [[2, 1], [1, 2], [6, 6]];
        $step = $this->play($this->begin(), $moves);
        $this->assertTrue($step->events[0]['done'], 'Na Mex is de beurt klaar.');
        $this->assertSame([6, 6, 2], $step->state['lives']);
        $this->assertSame(2, $step->events[3]['mexes']);

        $this->assertSame([6, 6, 5], $this->play($this->begin(3, ['mex' => 'normal']), $moves)->state['lives']);
        // Nooit meer levens kwijt dan je hebt.
        $few = $this->play([...$this->begin(), 'lives' => [6, 6, 3]], $moves);
        $this->assertSame([3, 0], [$few->events[3]['loss'], $few->events[3]['lives']]);
    }

    public function testOverwrittenMexCannotHappenButOnlyFinalScoresCount(): void
    {
        // Plaats 1 gooit eerst 31 en dan Mex: die telt een keer.
        $step = $this->play($this->begin(2), [[3, 1], [2, 1], [3, 1], [3, 2]]);
        $this->assertSame([6, 4], $step->state['lives']);
    }

    public function testTieIsDecidedWithOneThrowEach(): void
    {
        $tie = $this->play($this->begin(4), [[4, 1], 'stop', [1, 4], [6, 1], [4, 1]]);
        $this->assertSame(['type' => 'tied', 'seats' => [1, 2, 4], 'score' => 41], $tie->events[5]);
        $view = $this->game()->view($tie->state, 1);
        $this->assertSame([true, 1, true], [$view['tie'], $view['limit'], $view['limitFixed']]);
        $this->assertSame([true, true, false, true], array_column($view['players'], 'playing'));

        // Weer gelijk tussen twee: die gooien nog eens.
        $again = $this->play($tie->state, [[3, 1], [6, 6], [3, 1]]);
        $this->assertSame([1, 4], $again->events[3]['seats']);
        $this->assertSame([6, 6, 6, 5], $this->play($again->state, [[5, 1], [4, 1]])->state['lives']);

        // Mex in de beslissing maakt het niet duurder, Mex in de ronde zelf wel.
        $this->assertSame([5, 6, 6, 6], $this->play($again->state, [[5, 1], [2, 1]])->state['lives']);
        $mex = $this->play($this->begin(), [[2, 1], [4, 1], [4, 1], [5, 1], [6, 1]]);
        $this->assertSame([6, 4, 6], $mex->state['lives']);
    }

    public function testEliminationAndWinner(): void
    {
        $state = [...$this->begin(), 'lives' => [6, 1, 1]];
        $step = $this->play($state, [[6, 5], 'stop', [4, 1], [5, 4]]);
        $this->assertSame([6, 0, 1], $step->state['lives']);
        $this->assertSame([3], $this->game()->activeSeats($step->state), 'De volgende die nog meedoet begint.');
        $this->assertNull($this->game()->outcome($step->state));

        $end = $this->play($step->state, [[3, 1], 'stop', [5, 4]])->state;
        $this->assertSame(['winners' => [1]], $this->game()->outcome($end));
        $this->assertSame([], $this->game()->activeSeats($end));
        $this->assertNull($this->game()->view($end, 1)['turnSeat']);
    }

    public function testUnknownMoveIsRefused(): void
    {
        $this->expectException(InvalidMove::class);
        $this->game()->apply($this->begin(), 1, ['type' => 'gooi'], $this->rng());
    }

    /** De formule klopt met een simulatie waarin de anderen gooien tot ze erboven zitten. */
    public function testOddsMatchASimulation(): void
    {
        $rng = $this->rng(4);
        foreach ([[61, 2, 2], [300, 3, 1], [43, 1, 3]] as [$score, $coming, $limit]) {
            $lowest = 0.0;
            for ($i = 0; $i < 20000; $i++) {
                $share = 1.0;
                for ($other = 0; $other < $coming; $other++) {
                    for ($throw = 0; $throw < $limit; $throw++) {
                        $last = Maxxen::score($rng->int(1, 6), $rng->int(1, 6));
                        if ($last > $score) {
                            break;
                        }
                    }
                    $share *= $last > $score ? 1.0 : ($last === $score ? 0.5 : 0.0);
                }
                $lowest += $share;
            }
            $this->assertEqualsWithDelta($lowest / 20000, MaxxenOdds::stopping($score, null, $coming, $limit), 0.015);
        }
    }

    public function testBestBotStopsWhenSafe(): void
    {
        $state = $this->play($this->begin(), [[3, 1], [3, 1], [3, 1], [3, 2]])->state;
        $this->assertSame(['type' => 'stop'], $this->game()->botMove($state, 2, 10, $this->rng()));

        $low = $this->play($this->begin(), [[6, 1], [6, 1], [6, 1], [3, 2]])->state;
        $this->assertSame(['type' => 'throw'], $this->game()->botMove($low, 2, 10, $this->rng()));
    }

    public function testStarterBotLimitsTheOthers(): void
    {
        // Een hoge eerste worp: stoppen, want dan krijgt de rest ook maar een worp.
        $high = $this->play($this->begin(4), [[4, 4]])->state;
        $this->assertSame(['type' => 'stop'], $this->game()->botMove($high, 1, 10, $this->rng()));
        $low = $this->play($this->begin(4), [[3, 1]])->state;
        $this->assertSame(['type' => 'throw'], $this->game()->botMove($low, 1, 10, $this->rng()));
    }

    public function testLowLevelsUseAFixedThreshold(): void
    {
        // De eerste waarde (100) betekent: geen fout.
        foreach ([[[6, 1], 'stop'], [[5, 4], 'throw']] as [$dice, $expected]) {
            $state = $this->play($this->begin(), [$dice])->state;
            $this->assertSame(['type' => $expected], $this->game()->botMove($state, 1, 3, $this->dice(100)));
        }
    }

    public function testOnlyThePlayerInTurnMayMove(): void
    {
        $this->expectException(InvalidMove::class);
        $this->game()->apply($this->begin(), 2, ['type' => 'throw'], $this->rng());
    }

    public function testHigherLevelsWinMoreOften(): void
    {
        $game = $this->game();
        foreach ([[1, 4, 56], [4, 7, 51], [1, 10, 64]] as [$low, $high, $percent]) {
            $rng = $this->rng(8);
            $wins = 0;
            for ($i = 0; $i < 1500; $i++) {
                $state = $game->start([0, 1, 2, 3], ['lives' => '3'], $rng);
                while ($game->outcome($state) === null) {
                    $seat = $game->activeSeats($state)[0];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, ($seat + $i) % 2 === 0 ? $low : $high, $rng), $rng);
                }
                $wins += ($game->outcome($state)['winners'][0] + $i) % 2;
            }
            $this->assertGreaterThan($percent, 100 * $wins / 1500, "niveau {$high} tegen {$low}");
        }
    }
}
