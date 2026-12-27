<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\InvalidMove;
use Dg\Games\PandaGarden;
use Dg\Games\PandaGoals;
use Dg\Games\PandaMap;
use Dg\Games\Rng;
use PHPUnit\Framework\Attributes\DataProvider;

final class PandaGardenTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new PandaGarden();
    }

    /** Een dobbelsteen die steeds hetzelfde weer gooit. */
    private function weather(string $face): Rng
    {
        $index = array_search($face, PandaGarden::WEATHER, true);

        return new Rng(static fn (int $min, int $max): int => max($min, min($max, $index)));
    }

    /** @return array<string, mixed> plaats 0 is aan de beurt, in de eerste beurt */
    private function begin(int $players = 2, array $plots = []): array
    {
        $rng = new Rng(static fn (int $min, int $max): int => $min);
        $state = (new PandaGarden())->start(range(0, $players - 1), [], $rng);
        $state['map'] = PandaMapTest::map($plots)->toArray();

        return $state;
    }

    /** @return array<string, mixed> */
    private function move(array $state, array $move, ?Rng $rng = null): array
    {
        $game = new PandaGarden();

        return $game->apply($state, $game->activeSeats($state)[0], $move, $rng ?? $this->weather('wind'));
    }

    private function refused(array $state, array $move): void
    {
        try {
            $this->move($state, $move);
        } catch (InvalidMove) {
            $this->addToAssertionCount(1);

            return;
        }
        $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
    }

    private function options(array $state): array
    {
        $game = new PandaGarden();

        return $game->view($state, $game->activeSeats($state)[0])['options'];
    }

    /** De tweede beurt van plaats 0, met dit weer. */
    private function withWeather(string $face, array $plots = ['1,0' => ['green', 1], '0,1' => ['pink', 2]]): array
    {
        $state = $this->begin(2, $plots);
        $state['players'][0]['turns'] = 1;
        $state['turn'] = [...$state['turn'], 'player' => 1, 'left' => 0];

        return $this->move($state, ['type' => 'endTurn'], $this->weather($face));
    }

    public function testStart(): void
    {
        $state = $this->begin(4);
        $this->assertCount(27, $state['deck']);
        $this->assertSame(['green' => 11, 'yellow' => 9, 'pink' => 7], array_count_values(array_column($state['deck'], 0)));
        $this->assertCount(9, array_filter(array_column($state['deck'], 1)));
        foreach ($state['players'] as $player) {
            $this->assertSame(PandaGoals::KINDS, array_map(PandaGoals::kind(...), $player['hand']));
        }
        $this->assertNull($state['turn']['weather']);
        // Zonder percelen kunnen de figuren nog nergens heen.
        $this->assertSame(['plots', 'channel', 'goal'], $this->options($state)['actions']);
    }

    public function testDrawingAndPlacingAPlot(): void
    {
        $state = $this->move($this->begin(), ['type' => 'plots']);
        $drawn = $state['turn']['drawn'];
        $this->assertCount(3, $drawn);
        $this->refused($state, ['type' => 'channel']);
        $this->refused($state, ['type' => 'place', 'plot' => 3, 'to' => '1,0']);
        $this->refused($state, ['type' => 'place', 'plot' => 0, 'to' => '2,0']);
        $state = $this->move($state, ['type' => 'place', 'plot' => 1, 'to' => '1,0']);
        $this->assertSame($drawn[1][0], $state['map']['plots']['1,0']['color']);
        $this->assertSame([$drawn[0], $drawn[2]], array_slice($state['deck'], -2));
        $this->refused($state, ['type' => 'plots']);
        $this->refused($state, ['type' => 'endTurn']);
    }

    public function testTwoDifferentActionsPerTurn(): void
    {
        $state = $this->move($this->begin(2, ['1,0' => ['green'], '0,1' => ['green']]), ['type' => 'channel']);
        $this->refused($state, ['type' => 'channel']);
        // Een kanaal leggen kost geen actie, maar moet wel aansluiten.
        $this->refused($state, ['type' => 'dig', 'to' => '1,0|2,0']);
        $dug = $this->move($state, ['type' => 'dig', 'to' => '0,1|1,0']);
        $this->assertSame([0, 1, 19], [$dug['players'][0]['channels'], $dug['turn']['left'], $dug['channels']]);
        $this->refused($dug, ['type' => 'dig', 'to' => '0,1|1,0']);

        $state = $this->move($state, ['type' => 'gardener', 'to' => '1,0']);
        $this->assertSame([], $this->options($state)['actions']);
        $this->refused($state, ['type' => 'panda', 'to' => '1,0']);
        $this->assertSame(1, $this->move($state, ['type' => 'endTurn'])['turn']['player']);
    }

    public function testDrawingGoalsUpToFive(): void
    {
        $state = $this->move($this->begin(), ['type' => 'goal', 'kind' => 'panda']);
        $this->assertSame('panda', PandaGoals::kind($state['players'][0]['hand'][3]));
        $state = $this->begin();
        $state['players'][0]['hand'] = array_slice(array_keys(PandaGoals::all()), 0, 5);
        $this->refused($state, ['type' => 'goal', 'kind' => 'panda']);
        $state = $this->begin();
        $state['goals']['garden'] = [];
        $this->refused($state, ['type' => 'goal', 'kind' => 'garden']);
        $this->refused($state, ['type' => 'goal', 'kind' => 'bestaat-niet']);
    }

    public function testSunGivesAThirdAction(): void
    {
        $state = $this->withWeather('sun');
        $this->assertSame(3, $state['turn']['left']);
        foreach ([['type' => 'channel'], ['type' => 'gardener', 'to' => '1,0'], ['type' => 'panda', 'to' => '1,0']] as $move) {
            $this->refused($state, ['type' => 'endTurn']);
            $state = $this->move($state, $move);
        }
        $this->assertSame(['green' => 1, 'yellow' => 0, 'pink' => 0], $state['players'][0]['eaten']);
        $this->move($state, ['type' => 'endTurn']);
    }

    public function testWindAllowsTheSameActionTwice(): void
    {
        $state = $this->move($this->withWeather('wind'), ['type' => 'channel']);
        $this->assertContains('channel', $this->options($state)['actions']);
        $this->assertSame(2, $this->move($state, ['type' => 'channel'])['players'][0]['channels']);
    }

    public function testRainGrowsOneBambooOnWetGround(): void
    {
        $state = $this->withWeather('rain', ['1,0' => ['green', 1], '0,1' => ['pink', 4], '1,1' => ['pink', 0]]);
        $this->assertSame(['1,0'], $this->options($state)['rain']);
        $this->refused($state, ['type' => 'channel']);
        $this->refused($state, ['type' => 'rain', 'to' => '1,1']);
        $state = $this->move($state, ['type' => 'rain', 'to' => '1,0']);
        $this->assertSame([2, null, 2], [$state['map']['plots']['1,0']['bamboo'], $state['turn']['need'], $state['turn']['left']]);
        // Is er niets om te laten groeien, dan ga je meteen door.
        $this->assertNull($this->withWeather('rain', ['0,1' => ['pink', 4]])['turn']['need']);
    }

    public function testStormMovesThePandaAnywhere(): void
    {
        $state = $this->withWeather('storm', ['1,0' => ['green', 1], '0,1' => ['pink'], '1,1' => ['pink', 2]]);
        $this->refused($state, ['type' => 'storm', 'to' => '0,0']);
        $state = $this->move($state, ['type' => 'storm', 'to' => '1,1']);
        $this->assertSame([1, '1,1', 2], [$state['players'][0]['eaten']['pink'], $state['map']['panda'], $state['turn']['left']]);
        $this->assertContains('panda', $this->options($state)['actions']);
        $this->assertNull($this->withWeather('storm', [])['turn']['need']);
    }

    public function testCloudsGiveAnImprovement(): void
    {
        $state = $this->withWeather('clouds', ['1,0' => ['green'], '0,1' => ['pink', 2]]);
        $this->refused($state, ['type' => 'clouds', 'improvement' => 'zwembad']);
        $state = $this->move($state, ['type' => 'clouds', 'improvement' => 'enclosure']);
        $this->assertSame(2, $state['improvements']['enclosure']);
        $this->refused($state, ['type' => 'improve', 'improvement' => 'watershed', 'to' => '1,0']);
        $this->refused($state, ['type' => 'improve', 'improvement' => 'enclosure', 'to' => '0,1']);
        $state = $this->move($state, ['type' => 'improve', 'improvement' => 'enclosure', 'to' => '1,0']);
        $this->assertSame(['enclosure', 0], [$state['map']['plots']['1,0']['improvement'], $state['players'][0]['improvements']['enclosure']]);
    }

    public function testCloudsWithoutImprovementsBecomeAFreeChoice(): void
    {
        $state = $this->begin(2, ['1,0' => ['green']]);
        $state['improvements'] = array_fill_keys(PandaMap::IMPROVEMENTS, 0);
        $state['players'][0]['turns'] = 1;
        $state['turn'] = [...$state['turn'], 'player' => 1, 'left' => 0];
        $state = $this->move($state, ['type' => 'endTurn'], $this->weather('clouds'));
        $this->assertSame(['sun', 'rain', 'wind', 'storm'], $this->options($state)['weather']);
        $this->refused($state, ['type' => 'choice', 'weather' => 'clouds']);
    }

    public function testChoosingTheWeather(): void
    {
        $state = $this->withWeather('choice');
        $this->refused($state, ['type' => 'choice', 'weather' => 'choice']);
        $this->assertSame('storm', $this->move($state, ['type' => 'choice', 'weather' => 'storm'])['turn']['need']);
        $sun = $this->move($state, ['type' => 'choice', 'weather' => 'sun']);
        $this->assertSame([null, 3], [$sun['turn']['need'], $sun['turn']['left']]);
    }

    public function testCompletingAGoalReturnsTheBamboo(): void
    {
        $state = $this->begin();
        $state['players'][0]['hand'] = ['panda-all-1', 'panda-green-1'];
        $state['players'][0]['eaten'] = ['green' => 2, 'yellow' => 1, 'pink' => 1];
        $this->refused($state, ['type' => 'complete', 'goal' => 'panda-pink-1']);
        $state = $this->move($state, ['type' => 'complete', 'goal' => 'panda-all-1']);
        $this->assertSame(['green' => 1, 'yellow' => 0, 'pink' => 0], $state['players'][0]['eaten']);
        $this->assertSame(['green' => 29, 'yellow' => 27, 'pink' => 25], $state['map']['stock']);
        $this->assertSame([['panda-green-1'], ['panda-all-1'], 2], [$state['players'][0]['hand'], $state['players'][0]['done'], $state['turn']['left']]);
        $this->refused($state, ['type' => 'complete', 'goal' => 'panda-green-1']);
    }

    public function testAReachedGoalCanBeCompletedBeforeTheRain(): void
    {
        // Twee roze percelen van precies 3 hoog: door de regen zou er een te hoog worden.
        $state = $this->withWeather('rain', ['1,0' => ['pink', 3], '0,1' => ['pink', 3]]);
        $state['players'][0]['hand'] = ['garden-pink-many'];
        $state['map']['gardener'] = '1,0';
        $this->refused($state, ['type' => 'gardener', 'to' => '0,0']);
        $state = $this->move($state, ['type' => 'complete', 'goal' => 'garden-pink-many']);
        $this->assertSame([['garden-pink-many'], 'rain', 2], [$state['players'][0]['done'], $state['turn']['need'], $state['turn']['left']]);
        $this->assertNull($this->move($state, ['type' => 'rain', 'to' => '1,0'])['turn']['need']);
    }

    public function testTheTurnLimitDoesNotCutOffTheLastRound(): void
    {
        $state = $this->begin(2);
        $state['players'][1]['turns'] = 40;
        $state['turn']['left'] = 0;
        $game = new PandaGarden();
        $this->assertNotNull($game->outcome($this->move($state, ['type' => 'endTurn'])));
        $state['lastTurns'] = 2;
        $this->assertNull($game->outcome($this->move($state, ['type' => 'endTurn'])));
    }

    public function testEverybodyElseGetsOneMoreTurn(): void
    {
        $state = $this->begin(3);
        $state['players'][0]['done'] = array_fill(0, 7, 'panda-green-2');
        $state['players'][0]['hand'] = ['panda-green-1', 'panda-yellow-1'];
        $state['players'][0]['eaten'] = ['green' => 2, 'yellow' => 2, 'pink' => 0];
        $state['players'][1]['done'] = array_fill(0, 3, 'garden-green-many');
        $state = $this->move($state, ['type' => 'complete', 'goal' => 'panda-green-1']);
        $this->assertSame([3, true], [$state['lastTurns'], $state['players'][0]['bonus']]);
        // Nog een opdracht in dezelfde beurt telt, maar geeft geen tweede bonus.
        $state = $this->move($state, ['type' => 'complete', 'goal' => 'panda-yellow-1']);
        $this->assertSame(3, $state['lastTurns']);
        for ($i = 0; $i < 3; $i++) {
            $this->assertNull((new PandaGarden())->outcome($state));
            $state['turn']['need'] = null;
            $state['turn']['left'] = 0;
            $state = $this->move($state, ['type' => 'endTurn']);
        }
        $this->assertSame(['winners' => [1]], (new PandaGarden())->outcome($state));
        $this->assertSame([8 * 2 + 3 + 2, 27, 0], array_column($state['result']['scores'], 'total'));
        $this->assertSame([2, 0, 0], array_column($state['result']['scores'], 'bonus'));
    }

    public function testPandaGoalsDecideATie(): void
    {
        $end = function (array $done): array {
            $state = $this->begin();
            $state['players'][0]['done'] = $done[0];
            $state['players'][1]['done'] = $done[1];
            $state['lastTurns'] = 1;
            $state['turn']['left'] = 0;

            return (new PandaGarden())->outcome($this->move($state, ['type' => 'endTurn']))['winners'];
        };
        $this->assertSame([1], $end([['garden-green-none'], ['panda-all-1']]));
        $this->assertSame([0, 1], $end([['panda-all-2'], ['panda-all-1']]));
    }

    public function testNobodySeesTheGoalsOrPlotsOfOthers(): void
    {
        $game = new PandaGarden();
        $state = $this->move($this->begin(), ['type' => 'plots']);
        $other = $state;
        $other['players'][0]['hand'] = array_reverse($state['players'][0]['hand']);
        $other['turn']['drawn'] = array_reverse($state['turn']['drawn']);
        $other['deck'] = array_reverse($state['deck']);
        $other['goals'] = array_map(array_reverse(...), $state['goals']);
        $this->assertSame($game->view($state, 1), $game->view($other, 1));
        $this->assertNull($game->view($state, 1)['options']);

        $rng = $this->rng();
        $this->assertSame([], $game->applyStep($this->begin(), 0, ['type' => 'plots'], $rng, 0)->events);
        $this->assertSame([['type' => 'drewGoal', 'seat' => 0, 'kind' => 'panda']], $game->applyStep($this->begin(), 0, ['type' => 'goal', 'kind' => 'panda'], $rng, 0)->events);
    }

    public function testEventsCarryTheNewHeights(): void
    {
        $state = $this->begin(2, ['1,0' => ['green', 1], '0,1' => ['green', 0], '-1,0' => ['pink', 3]]);
        $step = (new PandaGarden())->applyStep($state, 0, ['type' => 'gardener', 'to' => '1,0'], $this->rng(), 0);
        $this->assertSame([['at' => '1,0', 'bamboo' => 2], ['at' => '0,1', 'bamboo' => 1]], $step->events[0]['heights']);
    }

    public function testStrangeMovesAreRefused(): void
    {
        $state = $this->begin(2, ['1,0' => ['green'], '0,1' => ['green']]);
        foreach ([[], ['type' => ['plots']], ['type' => 'gardener'], ['type' => 'gardener', 'to' => ['1,0']], ['type' => 'panda', 'to' => 1], ['type' => 'goal', 'kind' => ['panda']], ['type' => 'dig', 'to' => null], ['type' => 'improve', 'improvement' => [], 'to' => '1,0'], ['type' => 'complete', 'goal' => ['x']], ['type' => 'place', 'plot' => 0, 'to' => '1,1'], ['type' => 'rain', 'to' => '1,0']] as $move) {
            $this->refused($state, $move);
        }
        $placing = $this->move($state, ['type' => 'plots']);
        foreach ([['plot' => '0', 'to' => '1,1'], ['plot' => 0, 'to' => ['1,1']], ['plot' => -1, 'to' => '1,1']] as $move) {
            $this->refused($placing, ['type' => 'place', ...$move]);
        }
    }

    public function testNothingGetsLostDuringAGame(): void
    {
        $game = new PandaGarden();
        foreach ([2, 3, 4] as $players) {
            $rng = $this->rng($players);
            $state = $game->start(range(0, $players - 1), [], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, 3 + 2 * $seat, $rng), $rng);
                $map = $state['map'];
                $this->assertSame(27, count($map['plots']) + count($state['deck']) + count($state['turn']['drawn'] ?? []));
                $this->assertSame(20, count($map['channels']) + $state['channels'] + array_sum(array_column($state['players'], 'channels')));
                $bamboo = array_sum($map['stock']) + array_sum(array_column($map['plots'], 'bamboo')) + array_sum(array_map(static fn (array $player): int => array_sum($player['eaten']), $state['players']));
                $this->assertSame(78, $bamboo);
                $goals = array_merge(...array_values($state['goals']), ...array_column($state['players'], 'hand'), ...array_column($state['players'], 'done'));
                $this->assertCount(45, array_unique($goals));
            }
        }
    }

    /** @return iterable<string, array{int, int, float, int}> zwak, sterk, aandeel van de sterke, partijen */
    public static function levels(): iterable
    {
        yield '3 tegen 1' => [1, 3, 0.9, 30];
        yield '8 tegen 3' => [3, 8, 0.55, 60];
    }

    #[DataProvider('levels')]
    public function testStrongerBotsWinMore(int $weak, int $strong, float $share, int $games): void
    {
        $game = new PandaGarden();
        $rng = $this->rng(5);
        $won = 0.0;
        for ($i = 0; $i < $games; $i++) {
            $state = $game->start([0, 1], [], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === $i % 2 ? $strong : $weak, $rng), $rng);
            }
            $winners = $game->outcome($state)['winners'];
            $won += in_array($i % 2, $winners, true) ? 1 / count($winners) : 0;
        }
        $this->assertGreaterThan($share, $won / $games);
    }
}
