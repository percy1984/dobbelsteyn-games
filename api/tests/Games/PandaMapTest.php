<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\PandaGoals;
use Dg\Games\PandaMap;
use PHPUnit\Framework\TestCase;

final class PandaMapTest extends TestCase
{
    /** @param array<string, array{0: string, 1?: int, 2?: string|null}> $plots kleur, bamboe, verbetering */
    public static function map(array $plots, array $channels = [], string $gardener = PandaMap::POND, string $panda = PandaMap::POND): PandaMap
    {
        $map = new PandaMap([], $channels, $gardener, $panda);
        foreach ($plots as $spot => $plot) {
            $map->plots[$spot] = ['color' => $plot[0], 'bamboo' => $plot[1] ?? 0, 'improvement' => $plot[2] ?? null, 'wet' => false];
        }
        foreach ($map->plots as $spot => $plot) {
            $map->plots[$spot]['wet'] = $map->irrigated($spot);
        }

        return $map;
    }

    public function testPlotsGoNextToThePondOrNextToTwoPlots(): void
    {
        $this->assertEqualsCanonicalizing(['1,0', '0,1', '-1,1', '-1,0', '0,-1', '1,-1'], self::map([])->openSpots());
        $spots = self::map(['1,0' => ['green'], '0,1' => ['green']])->openSpots();
        $this->assertContains('1,1', $spots);
        $this->assertNotContains('2,0', $spots);
        $this->assertNotContains('1,0', $spots);
        $this->assertNotContains(PandaMap::POND, $spots);
        $this->assertCount(5, $spots);
    }

    public function testChannelsStartAtThePondAndConnect(): void
    {
        $map = self::map(['1,0' => ['green'], '0,1' => ['green'], '1,1' => ['yellow'], '2,0' => ['pink']]);
        // Alleen het kanaal dat met een punt aan de vijver ligt.
        $this->assertSame(['0,1|1,0'], $map->openEdges());
        $map->dig('0,1|1,0');
        $this->assertEqualsCanonicalizing(['0,1|1,1', '1,0|1,1'], $map->openEdges());
        $this->assertFalse($map->irrigated('1,1'));
        $map->dig('1,0|1,1');
        $this->assertTrue($map->irrigated('1,1'));
        $this->assertContains('1,1|2,0', $map->openEdges());
        // De eerste keer water geeft een stuk bamboe, daarna niet meer.
        $this->assertSame(1, $map->plots['1,1']['bamboo']);
        $map->dig('0,1|1,1');
        $this->assertSame(1, $map->plots['1,1']['bamboo']);
    }

    public function testFirstWaterAtThePondAndByAWatershed(): void
    {
        $map = self::map(['1,0' => ['green'], '0,1' => ['green']]);
        $map->place('-1,1', 'pink', null);
        $this->assertSame([1, 23], [$map->plots['-1,1']['bamboo'], $map->stock['pink']]);
        $map->place('1,1', 'yellow', null);
        $this->assertSame(0, $map->plots['1,1']['bamboo']);
        $this->assertContains('1,1', $map->improvable());
        $map->improve('1,1', 'watershed');
        $this->assertSame([true, 1], [$map->irrigated('1,1'), $map->plots['1,1']['bamboo']]);
        $this->assertNotContains('1,1', $map->improvable());
        $map->place('-1,0', 'green', 'fertilizer');
        $this->assertSame(2, $map->plots['-1,0']['bamboo']);
    }

    public function testFiguresWalkStraightAndNeverOverAGap(): void
    {
        $map = self::map(['1,0' => ['green'], '2,0' => ['green'], '4,0' => ['green'], '-1,0' => ['pink'], '0,1' => ['pink']]);
        $this->assertEqualsCanonicalizing(['1,0', '2,0', '-1,0', '0,1'], $map->reach(PandaMap::POND));
        // Over de vijver heen mag.
        $this->assertEqualsCanonicalizing(['1,0', '0,0', '-1,0'], $map->reach('2,0'));
    }

    public function testTheGardenerGrowsNeighboursOfTheSameColorWithWater(): void
    {
        $map = self::map(['1,0' => ['green', 1], '0,1' => ['green', 4], '1,1' => ['green', 0], '1,-1' => ['green', 1, 'fertilizer'], '2,-1' => ['yellow', 1, 'watershed']]);
        $map->moveGardener('1,0');
        $this->assertSame(['1,0' => 2, '0,1' => 4, '1,1' => 0, '1,-1' => 3, '2,-1' => 1], $map->heights());
        $this->assertSame(25, $map->stock['green']);
        $map->moveGardener('1,0');
        $this->assertSame(4, $map->plots['1,-1']['bamboo']);

        $map->stock['green'] = 1;
        $map->plots['1,0']['bamboo'] = $map->plots['0,1']['bamboo'] = 0;
        $map->moveGardener('1,0');
        $this->assertSame([1, 0, 0], [$map->plots['1,0']['bamboo'], $map->plots['0,1']['bamboo'], $map->stock['green']]);
    }

    public function testThePandaEatsExceptBehindAFence(): void
    {
        $map = self::map(['1,0' => ['green', 2], '0,1' => ['pink', 2, 'enclosure'], '-1,0' => ['yellow']]);
        $this->assertSame(['green', null, null, null], [$map->movePanda('1,0'), $map->movePanda('0,1'), $map->movePanda('-1,0'), $map->movePanda(PandaMap::POND)]);
        $this->assertSame([1, 2, 0], array_values($map->heights()));
    }

    public function testThereAreFifteenGoalsOfEachKind(): void
    {
        $kinds = array_count_values(array_column(PandaGoals::all(), 'kind'));
        $this->assertSame(['plots' => 15, 'garden' => 15, 'panda' => 15], $kinds);
    }

    public function testPatternsMayBeRotatedAndNeedWater(): void
    {
        $none = array_fill_keys(PandaMap::COLORS, 0);
        $reached = static fn (string $goal, array $spots, array $colors): bool => PandaGoals::reached(
            $goal,
            self::map(array_combine($spots, array_map(static fn (string $color): array => [$color, 0, 'watershed'], $colors))),
            $none,
        );
        $green = array_fill(0, 3, 'green');
        foreach ([['3,0', '4,0', '5,0'], ['3,0', '3,1', '3,2'], ['3,2', '4,1', '5,0']] as $line) {
            $this->assertTrue($reached('plots-line-green', $line, $green));
            $this->assertFalse($reached('plots-curve-green', $line, $green));
            $this->assertFalse($reached('plots-triangle-green', $line, $green));
        }
        $this->assertTrue($reached('plots-curve-green', ['3,0', '4,0', '4,1'], $green));
        $this->assertTrue($reached('plots-curve-green', ['3,1', '4,0', '5,0'], $green));
        $this->assertTrue($reached('plots-triangle-green', ['3,0', '4,0', '4,-1'], $green));
        $this->assertFalse($reached('plots-line-green', ['3,0', '4,0', '5,0'], ['green', 'green', 'pink']));

        // De ruit in twee kleuren: draaien en de kleuren omdraaien mag, spiegelen niet.
        $diamond = ['3,0', '4,0', '3,1', '4,1'];
        $this->assertTrue($reached('plots-diamond-green-pink', $diamond, ['green', 'green', 'pink', 'pink']));
        $this->assertTrue($reached('plots-diamond-green-pink', $diamond, ['pink', 'pink', 'green', 'green']));
        $this->assertFalse($reached('plots-diamond-green-pink', $diamond, ['green', 'pink', 'green', 'pink']));
        $this->assertFalse($reached('plots-diamond-green-pink', $diamond, ['green', 'pink', 'pink', 'green']));

        $dry = self::map(['3,0' => ['green'], '4,0' => ['green', 0, 'watershed'], '5,0' => ['green', 0, 'watershed']]);
        $this->assertFalse(PandaGoals::reached('plots-line-green', $dry, $none));
    }

    public function testGardenGoalsNeedTheExactHeightAndTheGardener(): void
    {
        $none = array_fill_keys(PandaMap::COLORS, 0);
        $plots = ['1,0' => ['green', 4], '0,1' => ['green', 4, 'fertilizer'], '-1,0' => ['pink', 3], '0,-1' => ['pink', 3, 'enclosure'], '1,-1' => ['yellow', 4]];
        $at = static fn (string $goal, string $gardener): bool => PandaGoals::reached($goal, self::map($plots, [], $gardener), $none);
        $this->assertTrue($at('garden-green-none', '1,0'));
        $this->assertFalse($at('garden-green-none', '0,1'));
        $this->assertTrue($at('garden-green-fertilizer', '0,1'));
        $this->assertFalse($at('garden-green-watershed', '0,1'));
        $this->assertFalse($at('garden-green-none', PandaMap::POND));
        $this->assertTrue($at('garden-pink-many', '0,-1'));
        $this->assertFalse($at('garden-pink-many', '1,0'));
        $this->assertFalse($at('garden-yellow-many', '1,-1'));
    }

    public function testPandaGoals(): void
    {
        $map = new PandaMap();
        $this->assertTrue(PandaGoals::reached('panda-green-1', $map, ['green' => 2, 'yellow' => 0, 'pink' => 0]));
        $this->assertFalse(PandaGoals::reached('panda-green-1', $map, ['green' => 1, 'yellow' => 5, 'pink' => 0]));
        $this->assertTrue(PandaGoals::reached('panda-all-1', $map, ['green' => 1, 'yellow' => 1, 'pink' => 1]));
        $this->assertFalse(PandaGoals::reached('panda-all-1', $map, ['green' => 3, 'yellow' => 1, 'pink' => 0]));
    }
}
