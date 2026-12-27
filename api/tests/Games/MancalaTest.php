<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\InvalidMove;
use Dg\Games\Mancala;
use Dg\Games\MancalaBot;
use Dg\Games\Rng;
use Dg\Games\Search\AlphaBeta;
use Dg\Games\Search\SearchGame;

final class MancalaTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new Mancala(botBudgetMs: 5);
    }

    /**
     * @param array<string, string> $settings
     * @return array<string, mixed> plaats 3 begint
     */
    private function begin(array $settings = []): array
    {
        $game = $this->game();

        return $game->start([3, 7], $game->normalizeSettings(['starter' => 'first', ...$settings]), $this->rng());
    }

    /**
     * @param list<int> $own kuiltjes en bak van plaats 3 (7 getallen)
     * @param list<int> $other kuiltjes en bak van plaats 7
     * @return array<string, mixed>
     */
    private function position(array $own, array $other, int $turn = 0, bool $capture = true): array
    {
        return [...$this->begin(['capture' => $capture ? 'on' : 'off']), 'board' => [...$own, ...$other], 'turn' => $turn];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function sow(array $state, int $pit): array
    {
        return $this->game()->apply($state, $this->game()->activeSeats($state)[0], ['type' => 'sow', 'pit' => $pit], $this->rng());
    }

    public function testStartsWithTheChosenNumberOfSeeds(): void
    {
        $this->assertSame([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], $this->begin()['board']);
        $this->assertSame(72, array_sum($this->begin(['seeds' => '6'])['board']));
    }

    public function testSowingPassesTheTurn(): void
    {
        $state = $this->sow($this->begin(), 0);

        $this->assertSame([0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0], $state['board']);
        $this->assertSame([7], $this->game()->activeSeats($state));
    }

    public function testLastSeedInYourStoreGivesAnotherTurn(): void
    {
        $state = $this->sow($this->begin(), 2);

        $this->assertSame(1, $state['board'][6]);
        $this->assertSame([3], $this->game()->activeSeats($state));
        $this->assertTrue($this->game()->view($state, 7)['lastMove']['again']);
    }

    public function testSkipsTheStoreOfTheOpponent(): void
    {
        $state = $this->sow($this->position([0, 0, 0, 0, 0, 9, 0], [1, 1, 1, 1, 1, 1, 5], capture: false), 5);

        // Eigen bak, zes kuiltjes van de ander, dan door naar de eigen kuiltjes 0 en 1.
        $this->assertSame([1, 1, 0, 0, 0, 0, 1, 2, 2, 2, 2, 2, 2, 5], $state['board']);

        $other = $this->sow($this->position([1, 1, 1, 1, 1, 1, 5], [0, 0, 0, 0, 0, 9, 0], turn: 1, capture: false), 5);
        $this->assertSame([2, 2, 2, 2, 2, 2, 5, 1, 1, 0, 0, 0, 0, 1], $other['board']);
    }

    public function testMoreThanThirteenSeedsGoAllTheWayRound(): void
    {
        $state = $this->sow($this->position([14, 0, 0, 0, 0, 1, 0], [1, 1, 1, 1, 1, 1, 0]), 0);

        // Dertien stenen komen weer in het startkuiltje; de veertiende in kuiltje 1 (nu 2, dus geen slag).
        $this->assertSame([1, 2, 1, 1, 1, 2, 1, 2, 2, 2, 2, 2, 2, 0], $state['board']);
    }

    public function testThirteenSeedsEndInTheEmptiedPitAndCapture(): void
    {
        $state = $this->sow($this->position([13, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 3, 0]), 0);

        // Tegenover kuiltje 0 ligt het laatste kuiltje van de ander: 3 + 1 stenen, plus de laatste zelf.
        $this->assertSame(1 + 5, $state['board'][6]);
        $this->assertSame(0, $state['board'][0]);
        $this->assertSame(0, $state['board'][12]);
    }

    public function testCapturesTheOppositeSeeds(): void
    {
        $own = [2, 0, 0, 0, 1, 0, 3];
        $other = [0, 1, 0, 5, 0, 0, 2]; // tegenover kuiltje 2 ligt index 10, het vierde kuiltje van de ander

        $state = $this->sow($this->position($own, $other), 0);
        $this->assertSame([0, 1, 0, 0, 1, 0, 9, 0, 1, 0, 0, 0, 0, 2], $state['board']);
        $this->assertSame(6, $this->game()->view($state, 3)['lastMove']['captured']);

        $off = $this->sow($this->position($own, $other, capture: false), 0);
        $this->assertSame([0, 1, 1, 0, 1, 0, 3, 0, 1, 0, 5, 0, 0, 2], $off['board']);

        $nothingOpposite = $this->sow($this->position($own, [0, 1, 0, 0, 0, 0, 2]), 0);
        $this->assertSame([0, 1, 1, 0, 1, 0, 3, 0, 1, 0, 0, 0, 0, 2], $nothingOpposite['board']);
    }

    public function testNoCaptureOnTheOtherSide(): void
    {
        $state = $this->sow($this->position([1, 0, 0, 0, 0, 2, 0], [0, 3, 0, 0, 0, 0, 0]), 5);

        $this->assertSame([1, 0, 0, 0, 0, 0, 1, 1, 3, 0, 0, 0, 0, 0], $state['board']);
    }

    public function testWhenOneSideIsEmptyTheRestIsSweptUp(): void
    {
        $state = $this->sow($this->position([0, 0, 0, 0, 0, 1, 20], [1, 0, 2, 0, 0, 4, 20]), 5);

        $this->assertSame([0, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 0, 0, 27], $state['board']);
        $this->assertSame(['winners' => [7]], $this->game()->outcome($state));
        $this->assertSame([], $this->game()->activeSeats($state));
        $this->assertFalse($state['lastMove']['again'], 'Na afloop is er geen extra beurt meer.');
        $this->expectException(InvalidMove::class);
        $this->game()->apply($state, 3, ['type' => 'sow', 'pit' => 0], $this->rng());
    }

    public function testEqualStoresAreADraw(): void
    {
        $state = $this->sow($this->position([0, 0, 0, 0, 0, 1, 20], [1, 0, 0, 0, 0, 0, 20]), 5);

        $this->assertSame(['winners' => []], $this->game()->outcome($state));
    }

    public function testRejectsIllegalMoves(): void
    {
        $state = $this->sow($this->begin(), 0);
        $state = $this->sow($state, 0); // plaats 3 is weer aan de beurt en kuiltje 0 is leeg
        foreach ([['type' => 'sow', 'pit' => 0], ['type' => 'sow', 'pit' => 6], ['type' => 'sow', 'pit' => -1], ['type' => 'sow', 'pit' => '1'], ['type' => 'sow'], ['pit' => 1], []] as $move) {
            try {
                $this->game()->apply($state, 3, $move, $this->rng());
                $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
            } catch (InvalidMove) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testEventsDescribeTheWholeMove(): void
    {
        $game = new Mancala();
        $step = $game->applyStep($this->position([2, 0, 0, 0, 1, 0, 3], [0, 1, 0, 5, 0, 0, 2]), 3, ['type' => 'sow', 'pit' => 0], $this->rng(), 0);

        $this->assertCount(1, $step->events);
        $event = $step->events[0];
        $this->assertSame('sown', $event['type']);
        $this->assertSame([1, 2], $event['path']);
        $this->assertSame(6, $event['captured']);
        $this->assertSame($step->state['board'], $event['after']);
        $this->assertSame(2, $event['before'][0]);
    }

    public function testNoSeedIsEverLost(): void
    {
        $rng = $this->rng(5);
        $bot = new MancalaBot(5);
        foreach (['3', '6'] as $seeds) {
            for ($i = 0; $i < 30; $i++) {
                $state = $this->begin(['seeds' => $seeds]);
                while ($this->game()->outcome($state) === null) {
                    $state = $this->sow($state, $rng->pick($bot->moves($state)));
                    $this->assertSame(12 * (int) $seeds, array_sum($state['board']));
                }
            }
        }
    }

    /** Met extra beurten: de zoeker moet ook goed rekenen als iemand twee keer achter elkaar zet. */
    public function testSearchFindsTheSameValueAsPlainMinimax(): void
    {
        $bot = new MancalaBot(1000);
        $rng = $this->rng(8);
        $twice = 0;
        for ($i = 0; $i < 25; $i++) {
            $state = $this->begin(['seeds' => '3']);
            for ($n = 0; $n < $i && !$state['over']; $n++) {
                $state = $bot->play($state, $rng->pick($bot->moves($state)));
            }
            if ($state['over']) {
                continue;
            }
            foreach ($bot->moves($state) as $move) {
                $next = $bot->play($state, $move);
                $twice += !$next['over'] && $next['turn'] === $state['turn'] ? 1 : 0;
            }
            $result = (new AlphaBeta($bot))->best($state, 4, INF, $rng);
            $this->assertSame($this->minimax($bot, $state, $state['turn'], $result['depth'], 0), $result['score']);
        }
        $this->assertGreaterThan(5, $twice);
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

    public function testBotTakesAnExtraTurnOrACapture(): void
    {
        $noMistakes = new Rng(static fn (int $min, int $max): int => $max);

        $this->assertSame(['type' => 'sow', 'pit' => 2], $this->game()->botMove($this->begin(), 3, 1, $noMistakes));
        $capture = $this->position([1, 0, 0, 0, 0, 3, 10], [1, 0, 0, 0, 9, 1, 10]);
        $this->assertSame(['type' => 'sow', 'pit' => 0], $this->game()->botMove($capture, 3, 6, $noMistakes));
    }

    public function testHigherLevelsWinMoreOften(): void
    {
        $game = $this->game();
        $rng = $this->rng(2);
        $score = 0;
        for ($i = 0; $i < 20; $i++) {
            $state = $this->begin(['starter' => $i % 2 ? 'first' : 'second']);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === 3 ? 2 : 8, $rng), $rng);
            }
            $score += match ($game->outcome($state)['winners']) {
                [7] => 1, [3] => -1, default => 0,
            };
        }
        $this->assertGreaterThanOrEqual(12, $score);
    }
}
