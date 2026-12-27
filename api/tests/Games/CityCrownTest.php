<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\CityCards;
use Dg\Games\CityCrown;
use Dg\Games\Game;
use Dg\Games\InvalidMove;
use PHPUnit\Framework\Attributes\DataProvider;

final class CityCrownTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new CityCrown();
    }

    /** @return array<string, mixed> */
    private function begin(int $players, array $settings = []): array
    {
        return (new CityCrown())->start(range(0, $players - 1), $settings, $this->rng());
    }

    /** @return array<string, mixed> */
    private function move(array $state, array $move): array
    {
        $game = new CityCrown();

        return $game->apply($state, $game->activeSeats($state)[0], $move, $this->rng());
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

    /**
     * Een ronde waarin de rollen al verdeeld zijn; plaats 0 heeft de eerste rol en is aan de beurt.
     *
     * @param list<list<int>> $roles
     * @param array<int, array<string, mixed>> $players afwijkingen per speler
     * @return array<string, mixed>
     */
    private function playing(array $roles, array $players = [], array $settings = []): array
    {
        $state = $this->begin(count($roles), $settings);
        $first = min($roles[0]);
        $state['draft'] = null;
        $state['open'] = [];
        $state['roles'] = $roles;
        $state['crown'] = 0;
        foreach ($state['players'] as $i => $player) {
            $state['players'][$i] = [...$player, 'gold' => 2, 'hand' => [], 'city' => [], ...($players[$i] ?? [])];
        }
        $state['called'] = $first;
        $state['revealed'] = [['role' => $first, 'seat' => 0]];
        $state['turn'] = [
            'player' => 0, 'role' => $first, 'gathered' => false, 'drawn' => null, 'keep' => 0, 'built' => 0,
            'income' => false, 'power' => false, 'workshop' => false, 'pawn' => false,
        ];

        return $state;
    }

    private const GOLD = ['type' => 'gather', 'what' => 'gold'];
    private const CARDS = ['type' => 'gather', 'what' => 'cards'];
    private const END = ['type' => 'endTurn'];

    public function testTheDeckHasTheAgreedCards(): void
    {
        $count = static fn (string $color): int => count(array_filter(CityCards::deck(true), static fn (string $card): bool => CityCards::color($card) === $color));
        $this->assertSame([12, 11, 20, 11, 8], array_map($count, ['yellow', 'blue', 'green', 'red', 'purple']));
        $worth = static fn (string $color): int => array_sum(array_map(static fn (string $card): int => CityCards::color($card) === $color ? CityCards::price($card) : 0, CityCards::deck(false)));
        $this->assertSame([46, 28, 50, 28, 0], array_map($worth, ['yellow', 'blue', 'green', 'red', 'purple']));
    }

    /** @return iterable<string, array{int, int, int}> spelers, open weggelegd, rollen per speler */
    public static function drafts(): iterable
    {
        yield '2' => [2, 0, 2];
        yield '3' => [3, 0, 2];
        yield '4' => [4, 2, 1];
        yield '5' => [5, 1, 1];
        yield '6' => [6, 0, 1];
        yield '7' => [7, 0, 1];
    }

    #[DataProvider('drafts')]
    public function testDraft(int $players, int $open, int $each): void
    {
        $game = new CityCrown();
        for ($seed = 1; $seed <= 25; $seed++) {
            $rng = $this->rng($seed);
            $state = $game->start(range(0, $players - 1), [], $rng);
            $this->assertSame([$state['crown']], $game->activeSeats($state));
            $this->assertCount($open, $state['open']);
            $this->assertNotContains(CityCrown::KING, $state['open']);
            $dropped = $state['open'];
            $closed = $state['draft']['closed'];
            while ($state['draft'] !== null) {
                $seat = $game->activeSeats($state)[0];
                $view = $game->view($state, $seat);
                $role = $rng->pick($view['draft']['choices']);
                if ($view['draft']['dropping']) {
                    $dropped[] = $role;
                }
                $last = $players === 7 && count($state['draft']['queue']) === 1;
                $this->assertSame($last, in_array($closed, $view['draft']['choices'], true));
                $state = $game->apply($state, $seat, ['type' => $view['draft']['dropping'] ? 'dropRole' : 'takeRole', 'role' => $role], $rng);
            }
            $taken = array_merge(...$state['roles']);
            $this->assertSame(array_fill(0, $players, $each), array_map(count(...), $state['roles']));
            $this->assertSame($taken, array_unique($taken));
            $this->assertSame([], array_intersect($taken, $dropped));
        }
    }

    public function testTwoPlayersPutRolesAside(): void
    {
        $state = [...$this->begin(2), 'crown' => 0];
        $state['draft'] = ['queue' => [[0, false], [1, true], [0, true], [1, true]], 'cards' => [1, 2, 3, 4, 5, 6, 7], 'closed' => 8, 'dropping' => false];
        $state = $this->move($state, ['type' => 'takeRole', 'role' => 1]);
        $state = $this->move($state, ['type' => 'takeRole', 'role' => 2]);
        $this->refused($state, ['type' => 'takeRole', 'role' => 3]);
        $state = $this->move($state, ['type' => 'dropRole', 'role' => 3]);
        $state = $this->move($state, ['type' => 'takeRole', 'role' => 4]);
        $state = $this->move($state, ['type' => 'dropRole', 'role' => 5]);
        $this->refused($state, ['type' => 'takeRole', 'role' => 5]);
        $state = $this->move($state, ['type' => 'takeRole', 'role' => 7]);
        // Wat je weglegde gaf je niet door; de rest wel, ook uit je eerste keuze.
        $this->assertSame([[2, 3, 6, 7], [4, 5, 6]], $state['passed']);
        $this->assertSame([[1, 4], [2, 7]], $state['roles']);
        $this->assertSame([1, 0], [$state['called'], $state['turn']['player']]);
    }

    public function testGatheringGoldOrCards(): void
    {
        $state = $this->playing([[4], [8]]);
        $this->refused($state, self::END);
        $this->assertSame(4, $this->move($state, self::GOLD)['players'][0]['gold']);
        $this->refused($this->move($state, self::GOLD), self::CARDS);

        [$first, $second] = $state['deck'];
        $drawn = $this->move($state, self::CARDS);
        $this->refused($drawn, self::END);
        $this->refused($drawn, ['type' => 'keep', 'cards' => [$first, $second]]);
        $kept = $this->move($drawn, ['type' => 'keep', 'cards' => [$second]]);
        $this->assertSame([$second], $kept['players'][0]['hand']);
        $this->assertSame($first, $kept['deck'][count($kept['deck']) - 1]);
        $this->assertTrue($kept['turn']['gathered']);

        $this->refused([...$state, 'deck' => []], self::CARDS);
    }

    public function testObservatoryAndLibrary(): void
    {
        $state = $this->move($this->playing([[4], [8]], [['city' => ['sterrenwacht']]]), self::CARDS);
        $this->assertSame([3, 1], [count($state['turn']['drawn']), $state['turn']['keep']]);
        $state = $this->move($this->playing([[4], [8]], [['city' => ['boekenzaal']]]), self::CARDS);
        $this->assertCount(2, $state['players'][0]['hand']);
        $state = $this->move($this->playing([[4], [8]], [['city' => ['boekenzaal', 'sterrenwacht']]]), self::CARDS);
        $this->assertSame([3, 2], [count($state['turn']['drawn']), $state['turn']['keep']]);
    }

    public function testBuilding(): void
    {
        $state = $this->playing([[4], [8]], [['gold' => 4, 'hand' => ['kapel', 'kapel', 'abdij', 'residentie', 'stadspoort']]]);
        $this->refused($state, ['type' => 'build', 'card' => 'kapel']);
        $state = $this->move($state, self::GOLD);
        $this->refused($state, ['type' => 'build', 'card' => 'burcht']);
        $built = $this->move($state, ['type' => 'build', 'card' => 'stadspoort']);
        $this->assertSame([0, ['stadspoort']], [$built['players'][0]['gold'], $built['players'][0]['city']]);
        $built = $this->move($state, ['type' => 'build', 'card' => 'kapel']);
        $this->assertSame(['kapel', 'abdij', 'residentie', 'stadspoort'], $built['players'][0]['hand']);
        $this->refused($built, ['type' => 'build', 'card' => 'abdij']);

        $state['players'][0]['gold'] = 1;
        $this->refused($state, ['type' => 'build', 'card' => 'abdij']);
        $state['players'][0]['city'] = ['kapel'];
        $this->refused($state, ['type' => 'build', 'card' => 'kapel']);
    }

    public function testArchitectDrawsTwoMoreAndBuildsThree(): void
    {
        $state = $this->move($this->playing([[7], [8]], [['gold' => 20, 'hand' => ['kapel', 'abdij', 'priorij', 'basiliek']]]), self::GOLD);
        $this->assertCount(6, $state['players'][0]['hand']);
        foreach (['kapel', 'abdij', 'priorij'] as $card) {
            $state = $this->move($state, ['type' => 'build', 'card' => $card]);
        }
        $this->refused($state, ['type' => 'build', 'card' => 'basiliek']);
    }

    public function testIncomePerColorAndTheMerchantsExtraGold(): void
    {
        $city = ['slot', 'landgoed', 'kapel', 'herberg', 'werf', 'gildehuis', 'burcht', 'doolhof'];
        foreach ([4 => 2, 5 => 1, 6 => 3, 8 => 1] as $role => $income) {
            $state = $this->playing([[$role], []], [['city' => $city]], ['cityPlan' => '8']);
            $state = $this->move($state, ['type' => 'income']);
            $this->assertSame(2 + $income, $state['players'][0]['gold']);
            $this->refused($state, ['type' => 'income']);
            $state = $this->move($state, self::GOLD);
            $this->assertSame(4 + $income + ($role === 6 ? 1 : 0), $state['players'][0]['gold']);
        }
        $this->refused($this->playing([[7], []], [['city' => $city]]), ['type' => 'income']);

        // Vergeten goud krijg je aan het eind van je beurt, ook na het slopen.
        $state = $this->move($this->playing([[8], []], [['city' => ['burcht', 'gevang']], ['city' => ['kapel']]]), self::GOLD);
        $this->assertSame(6, $this->move($state, self::END)['players'][0]['gold']);
        $this->assertSame(6, $this->move($state, ['type' => 'destroy', 'seat' => 1, 'card' => 'kapel'])['players'][0]['gold']);
    }

    public function testAssassinSilencesARoleAndTheThiefCannotNameIt(): void
    {
        $state = $this->playing([[1], [2], [6], [7]]);
        $this->refused($state, ['type' => 'murder', 'role' => 1]);
        $this->refused($state, ['type' => 'steal', 'role' => 6]);
        $state = $this->move($state, ['type' => 'murder', 'role' => 6]);
        $this->refused($state, ['type' => 'murder', 'role' => 7]);
        $state = $this->move($this->move($state, self::GOLD), self::END);
        $this->assertSame(2, $state['called']);
        foreach ([1, 2, 6] as $role) {
            $this->refused($state, ['type' => 'steal', 'role' => $role]);
        }
        $state = $this->move($state, ['type' => 'steal', 'role' => 7]);
        $state['players'][3]['gold'] = 5;
        $state = $this->move($this->move($state, self::GOLD), self::END);
        // De koopman is overgeslagen, de bouwmeester is zijn goud kwijt.
        $this->assertSame([7, 3], [$state['called'], $state['turn']['player']]);
        $this->assertSame([9, 0], [$state['players'][1]['gold'], $state['players'][3]['gold']]);
        $this->assertContains(['role' => 6, 'seat' => null], $state['revealed']);
    }

    public function testMagicianSwapsHandsOrExchangesCards(): void
    {
        $state = $this->playing([[3], [8]], [['hand' => ['kapel', 'abdij', 'abdij']], ['hand' => ['burcht']]]);
        $this->refused($state, ['type' => 'swap', 'seat' => 0]);
        $swapped = $this->move($state, ['type' => 'swap', 'seat' => 1]);
        $this->assertSame([['burcht'], ['kapel', 'abdij', 'abdij']], array_column($swapped['players'], 'hand'));
        $this->refused($swapped, ['type' => 'exchange', 'cards' => ['burcht']]);

        $this->refused($state, ['type' => 'exchange', 'cards' => ['kapel', 'kapel']]);
        $this->refused($state, ['type' => 'exchange', 'cards' => []]);
        $top = array_slice($state['deck'], 0, 2);
        $exchanged = $this->move($state, ['type' => 'exchange', 'cards' => ['abdij', 'abdij']]);
        $this->assertSame(['kapel', ...$top], $exchanged['players'][0]['hand']);
        $this->assertSame(['abdij', 'abdij'], array_slice($exchanged['deck'], -2));

        $exchanged = $this->move([...$state, 'deck' => ['slot']], ['type' => 'exchange', 'cards' => ['abdij', 'abdij']]);
        $this->assertSame([['kapel', 'slot', 'abdij'], ['abdij']], [$exchanged['players'][0]['hand'], $exchanged['deck']]);
    }

    public function testTheKingGetsTheCrownAlsoWhenMurdered(): void
    {
        $state = $this->playing([[3], [4], [8]]);
        $state = $this->move($this->move($state, self::GOLD), self::END);
        $this->assertSame([1, 1], [$state['crown'], $state['turn']['player']]);

        $state = $this->playing([[1], [4], [8]]);
        $state = $this->move($this->move($state, ['type' => 'murder', 'role' => 4]), self::GOLD);
        $state = $this->move($state, self::END);
        $this->assertSame([0, 2], [$state['crown'], $state['turn']['player']]);
        $state = $this->move($this->move($state, self::GOLD), self::END);
        $this->assertSame([1, 2], [$state['crown'], $state['round']]);
        $this->assertSame([1], (new CityCrown())->activeSeats($state));
    }

    public function testCondottiereDestroysForOneLess(): void
    {
        $state = $this->playing([[8], [5], [6], [7]], [
            ['gold' => 0],
            ['city' => ['kapel']],
            ['city' => ['vesting', 'priorij', 'basiliek', 'kapel']],
            ['city' => ['kapel', 'abdij', 'priorij', 'basiliek', 'slot', 'herberg', 'werf']],
        ]);
        $this->refused($state, ['type' => 'destroy', 'seat' => 2, 'card' => 'kapel']);
        $state = $this->move($state, self::GOLD);
        // Niet bij de prediker, niet in een volle stad, geen vesting, niet te duur en niet bij jezelf.
        $this->assertEquals((object) [2 => ['priorij', 'kapel']], (new CityCrown())->view($state, 0)['options']['destroy']);
        foreach ([[1, 'kapel'], [3, 'kapel'], [2, 'vesting'], [2, 'basiliek'], [0, 'kapel']] as [$seat, $card]) {
            $this->refused($state, ['type' => 'destroy', 'seat' => $seat, 'card' => $card]);
        }
        $done = $this->move($state, ['type' => 'destroy', 'seat' => 2, 'card' => 'priorij']);
        $this->assertSame([0, ['vesting', 'basiliek', 'kapel']], [$done['players'][0]['gold'], $done['players'][2]['city']]);
        $this->assertSame(2, $done['round']);

        // Een vermoorde prediker is niet beschermd.
        $this->assertSame(['kapel'], ((array) (new CityCrown())->view([...$state, 'murdered' => 5], 0)['options']['destroy'])[1]);
    }

    public function testWorkshopAndPawnshopOncePerTurn(): void
    {
        $state = $this->playing([[4], [8]], [['gold' => 5, 'hand' => ['kapel', 'abdij'], 'city' => ['werkplaats', 'pandjeshuis']]]);
        $state = $this->move($state, ['type' => 'workshop']);
        $this->assertSame([3, 4], [$state['players'][0]['gold'], count($state['players'][0]['hand'])]);
        $this->refused($state, ['type' => 'workshop']);
        $state = $this->move($state, ['type' => 'pawn', 'card' => 'kapel']);
        $this->assertSame([4, 'kapel'], [$state['players'][0]['gold'], $state['deck'][count($state['deck']) - 1]]);
        $this->refused($state, ['type' => 'pawn', 'card' => 'abdij']);
        $this->refused($this->playing([[4], [8]], [['gold' => 5, 'hand' => ['kapel']]]), ['type' => 'pawn', 'card' => 'kapel']);
    }

    public function testTheRoundIsFinishedAfterTheFirstFullCity(): void
    {
        $six = ['kapel', 'abdij', 'priorij', 'herberg', 'wachthuis', 'landgoed'];
        $state = $this->playing([[4], [8]], [['gold' => 5, 'hand' => ['doolhof'], 'city' => $six], ['gold' => 9, 'city' => ['schatkamer', 'stadspoort']]], ['cityPlan' => '7']);
        $state = $this->move($this->move($state, self::GOLD), ['type' => 'build', 'card' => 'doolhof']);
        $this->assertSame(0, $state['first']);
        $state = $this->move($state, self::END);
        $this->assertNull((new CityCrown())->outcome($state));
        $state = $this->move($this->move($state, self::GOLD), self::END);
        $this->assertSame(['winners' => [1]], (new CityCrown())->outcome($state));
        // Stad 0: 13 voor de gebouwen, 3 voor vijf kleuren (doolhof telt mee), 4 als eerste. Stad 1: 5 + 8 + 11 goud.
        $this->assertSame([20, 24], array_column($state['result']['scores'], 'total'));
    }

    public function testPoints(): void
    {
        $city = ['kapel', 'abdij', 'priorij', 'herberg', 'wachthuis', 'landgoed', 'slot'];
        $this->assertSame(['buildings' => 15, 'colors' => 0, 'complete' => 2, 'treasury' => 0, 'total' => 17], CityCards::points($city, 9, 7, false));
        $this->assertSame(0, CityCards::points($city, 9, 8, false)['complete']);
        // Het doolhof mag zelf paars zijn of een ontbrekende kleur vervangen, maar niet allebei.
        $this->assertSame(3, CityCards::points(['kapel', 'herberg', 'wachthuis', 'doolhof', 'vesting'], 0, 7, false)['colors']);
        $this->assertSame(0, CityCards::points(['kapel', 'herberg', 'doolhof', 'vesting'], 0, 7, false)['colors']);
    }

    public function testATieIsDecidedByBuildingsAndThenGold(): void
    {
        $end = function (array $a, array $b): array {
            $state = [...$this->playing([[8], [4]], [$a, $b]), 'first' => 1];

            return (new CityCrown())->outcome($this->move($this->move($state, self::GOLD), self::END))['winners'];
        };
        $full = ['kapel', 'abdij', 'priorij', 'herberg', 'wachthuis', 'markthal', 'bakkerij', 'gevang'];
        $this->assertSame([0], $end(['city' => ['basiliek', 'gildehuis', 'burcht', 'priorij']], ['city' => $full]));
        $this->assertSame([1], $end(['gold' => 1, 'city' => ['slot']], ['gold' => 4, 'city' => ['slot']]));
        $this->assertSame([0, 1], $end(['gold' => 2, 'city' => ['slot']], ['gold' => 4, 'city' => ['slot']]));
    }

    public function testCitySizeAndPurpleSettings(): void
    {
        foreach ([[2, 'standard', 8], [3, 'standard', 8], [4, 'standard', 7], [2, '7', 7], [7, '8', 8]] as [$players, $plan, $size]) {
            $this->assertSame($size, $this->begin($players, ['cityPlan' => $plan])['size']);
        }
        $state = $this->begin(2, ['purple' => 'off']);
        $cards = [...$state['deck'], ...$state['players'][0]['hand'], ...$state['players'][1]['hand']];
        $this->assertCount(54, $cards);
        $this->assertNotContains('purple', array_map(CityCards::color(...), $cards));
    }

    public function testNobodySeesHiddenRolesOrCards(): void
    {
        $game = new CityCrown();
        $state = $this->begin(4);
        $active = $game->activeSeats($state)[0];
        $view = $game->view($state, ($active + 1) % 4);
        $this->assertSame([], $view['draft']['choices']);
        $this->assertSame(5, $view['draft']['left']);
        $this->assertArrayNotHasKey('closed', $game->view($state, $active)['draft']);

        // Wat plaats 0 ziet en hoort verandert niet als de verborgen rollen en kaarten anders zijn.
        $state = $this->playing([[2], [5], [6], [8]], [[], ['hand' => ['kapel']], ['hand' => ['slot']], ['hand' => ['werf']]]);
        $other = $state;
        $other['roles'] = [[2], [8], [5], [6]];
        $other['players'][1]['hand'] = ['burcht'];
        $other['deck'] = array_reverse($state['deck']);
        $this->assertEquals($game->view($state, 0), $game->view($other, 0));

        $step = $game->applyStep($state, 0, self::CARDS, $this->rng(), 0);
        $this->assertSame([], $step->events);
        $this->assertNull($game->view($step->state, 1)['options']);
        $step = $game->applyStep($step->state, 0, ['type' => 'keep', 'cards' => [$step->state['turn']['drawn'][0]]], $this->rng(), 0);
        $this->assertSame([['type' => 'drew', 'seat' => 0, 'count' => 1]], $step->events);
        $this->assertSame([['type' => 'chose', 'seat' => $active]], $game->applyStep($this->begin(4), $active, ['type' => 'takeRole', 'role' => $this->begin(4)['draft']['cards'][0]], $this->rng(), 0)->events);
    }

    public function testStrangeMovesAreRefused(): void
    {
        $state = $this->playing([[1], [8]], [['hand' => ['kapel']]]);
        foreach ([[], ['type' => 7], ['type' => 'gather', 'what' => []], ['type' => 'build', 'card' => ['kapel']], ['type' => 'murder', 'role' => '4'], ['type' => 'keep', 'cards' => ['kapel']], ['type' => 'takeRole', 'role' => 4], ['type' => 'exchange', 'cards' => 'kapel'], ['type' => 'exchange', 'cards' => [['kapel']]], ['type' => 'destroy', 'seat' => '1', 'card' => 'kapel']] as $move) {
            $this->refused($state, $move);
        }
        $magician = $this->playing([[3], [8]], [['hand' => ['kapel']]]);
        foreach (['kapel', [['kapel']], ['x' => 'kapel'], [null]] as $cards) {
            $this->refused($magician, ['type' => 'exchange', 'cards' => $cards]);
        }
    }

    public function testNoCardIsEverLost(): void
    {
        $game = new CityCrown();
        $expected = CityCards::deck(true);
        sort($expected);
        foreach ([2, 3, 5, 7] as $players) {
            $rng = $this->rng($players);
            $state = $game->start(range(0, $players - 1), [], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, 3 + $seat, $rng), $rng);
                $cards = array_merge($state['deck'], $state['turn']['drawn'] ?? [], ...array_column($state['players'], 'hand'), ...array_column($state['players'], 'city'));
                sort($cards);
                $this->assertSame($expected, $cards);
            }
        }
    }

    /** @return iterable<string, array{int, int, float}> zwak, sterk, aandeel van de sterke van vier spelers */
    public static function levels(): iterable
    {
        yield '3 tegen 1' => [1, 3, 0.45];
        yield '7 tegen 4' => [4, 7, 0.29];
        yield '10 tegen 7' => [7, 10, 0.29];
    }

    #[DataProvider('levels')]
    public function testStrongerBotsWinMore(int $weak, int $strong, float $share): void
    {
        $game = new CityCrown();
        $rng = $this->rng(5);
        $won = 0.0;
        for ($i = 0; $i < 400; $i++) {
            $state = $game->start([0, 1, 2, 3], [], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === $i % 4 ? $strong : $weak, $rng), $rng);
            }
            $winners = $game->outcome($state)['winners'];
            $won += in_array($i % 4, $winners, true) ? 1 / count($winners) : 0;
        }
        $this->assertGreaterThan($share, $won / 400);
    }
}
