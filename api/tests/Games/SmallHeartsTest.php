<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;
use Dg\Games\SmallHearts;
use Dg\Games\SmallHeartsBot;

final class SmallHeartsTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new SmallHearts(botBudgetMs: 3);
    }

    /**
     * Vier spelers op plaats 1 tot en met 4, speler 0 (plaats 1) komt uit.
     *
     * @param list<list<string>> $hands
     * @param array<string, string> $settings
     * @param array<string, mixed> $change
     * @return array<string, mixed>
     */
    private function position(array $hands, array $settings = [], array $change = []): array
    {
        $state = $this->game()->start(range(1, count($hands)), $settings, $this->rng());

        // Standaard niet meer in de eerste slag: `played` is dan al gevuld.
        return [...$state, 'hands' => $hands, 'turn' => 0, 'played' => ['D9', 'DT', 'DJ', 'DQ'], ...$change];
    }

    /**
     * Speelt deze kaarten achter elkaar, steeds door wie aan de beurt is.
     *
     * @param array<string, mixed> $state
     * @param list<string> $cards
     */
    private function playAll(array $state, array $cards): GameStep
    {
        $game = new SmallHearts();
        $events = [];
        foreach ($cards as $card) {
            $step = $game->applyStep($state, $game->activeSeats($state)[0], ['type' => 'play', 'card' => $card], $this->rng(), 0);
            $state = $step->state;
            $events = [...$events, ...$step->events];
        }

        return new GameStep($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function assertRefused(array $state, array $move): void
    {
        try {
            $this->game()->apply($state, $this->game()->activeSeats($state)[0], $move, $this->rng());
            $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
        } catch (InvalidMove) {
            $this->addToAssertionCount(1);
        }
    }

    public function testDeckAndPenaltyPoints(): void
    {
        foreach ([3 => 30, 4 => 32] as $players => $size) {
            $deck = SmallHearts::deck($players);
            $this->assertCount($size, $deck);
            $this->assertSame(15, array_sum(array_map(SmallHearts::pointsOf(...), $deck)));
            $state = $this->game()->start(range(1, $players), [], $this->rng());
            $this->assertCount(intdiv($size, $players), $state['hands'][0]);
            $this->assertCount($size, array_unique(array_merge(...$state['hands'])));
        }
    }

    public function testThePlayerAfterTheDealerLeads(): void
    {
        $state = $this->game()->start([1, 2, 3, 4], [], $this->rng());

        $this->assertSame(($state['dealer'] + 1) % 4, $state['turn']);
    }

    public function testMustFollowSuit(): void
    {
        $state = $this->playAll($this->position([['S7'], ['S9', 'HA'], ['HK'], ['SA']]), ['S7'])->state;

        $this->assertSame(['S9'], $this->game()->view($state, 2)['legal']);
        $this->assertSame([], $this->game()->view($state, 3)['legal']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'HA']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'SA']);
        $this->assertRefused($state, ['type' => 'play', 'card' => ['S9']]);
        $this->assertRefused($state, ['type' => 'pit', 'option' => 'others']);
    }

    public function testHighestCardOfTheLedSuitTakesTheTrickAndLeads(): void
    {
        $step = $this->playAll($this->position([['S7', 'D7'], ['SK', 'D8'], ['HA', 'D9'], ['SQ', 'DT']]), ['S7', 'SK', 'HA', 'SQ']);

        $this->assertSame([2], $this->game()->activeSeats($step->state));
        $this->assertSame([0, 6, 0, 0], $step->state['taken']);
        $this->assertSame(['played', 'played', 'played', 'played', 'trick'], array_column($step->events, 'type'));
        $this->assertSame(['type' => 'trick', 'seat' => 2, 'points' => 6], array_slice($step->events[4], 0, 3));
        $this->assertSame([], $step->state['trick']);
        $this->assertSame(['S'], $step->state['voids'][2]);
    }

    public function testFirstTrickWithoutPenaltyCards(): void
    {
        $settings = ['firstTrick' => 'no-penalty-cards'];
        $state = $this->position([['H7', 'S7'], ['SQ', 'SK'], ['HA', 'CJ'], ['HK', 'D9']], $settings, ['played' => []]);
        $this->assertSame(['S7'], $this->game()->view($state, 1)['legal']);
        $state = $this->playAll($state, ['S7'])->state;
        $this->assertSame(['SK'], $this->game()->view($state, 2)['legal']);
        $state = $this->playAll($state, ['SK'])->state;
        $this->assertSame(['HA', 'CJ'], $this->game()->view($state, 3)['legal'], 'Alleen strafkaarten: dan mag het toch.');

        $state = $this->playAll($state, ['CJ', 'D9'])->state;
        $this->assertSame(['SQ'], $this->game()->view($state, 2)['legal'], 'Vanaf de tweede slag mag alles.');
    }

    public function testRoundEndsAndPointsAreAdded(): void
    {
        $step = $this->playAll($this->position([['H7'], ['H8'], ['H9'], ['HT']], [], ['taken' => [5, 2, 4, 0], 'points' => [10, 0, 0, 0]]), ['H7', 'H8', 'H9', 'HT']);

        $this->assertSame([15, 2, 4, 4], $step->state['points']);
        $this->assertSame(2, $step->state['round']);
        $this->assertSame(['trick', 'roundEnded', 'dealt'], array_slice(array_column($step->events, 'type'), 4));
        $this->assertSame(['seat' => 1, 'round' => 5, 'total' => 15], $step->events[5]['scores'][0]);
    }

    public function testAPitGivesTheOthersFifteen(): void
    {
        $step = $this->playAll($this->position([['HA'], ['H8'], ['H9'], ['HT']], [], ['taken' => [11, 0, 0, 0], 'points' => [10, 0, 1, 2]]), ['HA', 'H8', 'H9', 'HT']);

        $this->assertSame([10, 15, 16, 17], $step->state['points']);
        $this->assertContains('pit', array_column($step->events, 'type'));
    }

    public function testAPitCanBeTakenOffYourOwnScore(): void
    {
        foreach (['self' => [5, 0, 1, 2], 'others' => [20, 15, 16, 17]] as $option => $expected) {
            $step = $this->playAll($this->position([['HA'], ['H8'], ['H9'], ['HT']], ['pit' => 'choose'], ['taken' => [11, 0, 0, 0], 'points' => [20, 0, 1, 2]]), ['HA', 'H8', 'H9', 'HT']);
            $this->assertSame('pit', $step->state['phase']);
            $this->assertSame([1], $this->game()->activeSeats($step->state));
            $this->assertRefused($step->state, ['type' => 'pit', 'option' => 'niets']);
            $state = $this->game()->apply($step->state, 1, ['type' => 'pit', 'option' => $option], $this->rng());
            $this->assertSame($expected, $state['points']);
            $this->assertSame('play', $state['phase']);
        }
        $this->assertSame([0, 9], SmallHearts::totals([10, 9], [15, 0], false, [], 'self'), 'Nooit onder nul.');
    }

    public function testNoPitChoiceOnTheWayDown(): void
    {
        $step = $this->playAll($this->position([['HA'], ['H8'], ['H9'], ['HT']], ['pit' => 'choose', 'countdown' => 'on'], ['down' => true, 'taken' => [11, 0, 0, 0], 'points' => [40, 9, 9, 9]]), ['HA', 'H8', 'H9', 'HT']);

        $this->assertSame('play', $step->state['phase']);
        $this->assertSame([25, 9, 9, 9], $step->state['points']);
    }

    public function testBotOnlyEndsTheGameWithAPitWhenItWins(): void
    {
        foreach ([[[40, 36, 5, 0], 'self'], [[3, 36, 5, 4], 'others'], [[20, 10, 5, 0], 'self'], [[10, 12, 5, 0], 'others'], [[10, 40, 0, 0], 'others'], [[14, 40, 0, 0], 'others'], [[16, 40, 0, 0], 'self']] as [$points, $option]) {
            $state = $this->position([[], [], [], []], ['pit' => 'choose'], ['phase' => 'pit', 'taken' => [15, 0, 0, 0], 'points' => $points]);
            $this->assertSame($option, $this->game()->botMove($state, 1, 10, $this->rng())['option'], implode(' ', $points));
        }
    }

    public function testLowestTotalWinsAtTheLimit(): void
    {
        $step = $this->playAll($this->position([['H7'], ['H8'], ['H9'], ['HA']], ['end' => '30'], ['points' => [3, 3, 10, 26]]), ['H7', 'H8', 'H9', 'HA']);

        $this->assertSame(['winners' => [1, 2]], $this->game()->outcome($step->state));
        $this->assertSame([], $this->game()->activeSeats($step->state));
        $this->assertSame('roundEnded', $step->events[count($step->events) - 1]['type']);
    }

    public function testCountdownTurnsAtTheLimitAndThenSubtracts(): void
    {
        $settings = ['end' => '30', 'countdown' => 'on'];
        $turn = $this->playAll($this->position([['H7'], ['H8'], ['H9'], ['HA']], $settings, ['points' => [3, 3, 10, 26]]), ['H7', 'H8', 'H9', 'HA']);
        $this->assertNull($this->game()->outcome($turn->state));
        $this->assertTrue($turn->state['down']);
        $this->assertTrue($turn->events[5]['turned']);

        $down = $this->playAll($this->position([['H7'], ['H8'], ['H9'], ['HA']], $settings, ['down' => true, 'points' => [3, 3, 10, 26], 'taken' => [2, 0, 0, 5]]), ['H7', 'H8', 'H9', 'HA']);
        $this->assertSame([1, 3, 10, 17], $down->state['points']);
        $this->assertSame(-2, $down->events[5]['scores'][0]['round']);
    }

    public function testZeroExactlyOrPast(): void
    {
        $hands = [['H7'], ['H8'], ['H9'], ['HA']];
        $change = ['down' => true, 'points' => [3, 6, 10, 20], 'taken' => [5, 5, 0, 1]];
        $exact = $this->playAll($this->position($hands, ['countdown' => 'on'], $change), ['H7', 'H8', 'H9', 'HA']);
        $this->assertSame([2, 1, 10, 15], $exact->state['points'], '3 min 5 wordt 2.');
        $this->assertNull($this->game()->outcome($exact->state));

        $past = $this->playAll($this->position($hands, ['countdown' => 'on', 'zero' => 'past'], $change), ['H7', 'H8', 'H9', 'HA']);
        $this->assertSame(-2, $past->state['points'][0]);
        $this->assertSame(['winners' => [1]], $this->game()->outcome($past->state));

        $hit = $this->playAll($this->position($hands, ['countdown' => 'on'], [...$change, 'points' => [5, 5, 10, 20]]), ['H7', 'H8', 'H9', 'HA']);
        $this->assertSame(['winners' => [1, 2]], $this->game()->outcome($hit->state));

        // Een pit telt op de terugweg gewoon als 15 punten voor jezelf.
        $this->assertSame([5, 20], SmallHearts::totals([20, 20], [15, 0], true, ['zero' => 'exact'], 'others'));
    }

    public function testHandsOfOthersStayHidden(): void
    {
        $game = new SmallHearts();
        $step = $game->startStep([1, 2, 3, 4], [], $this->rng(), 0);
        $view = $game->view($step->state, 1);

        $this->assertSame($step->state['hands'][0], $view['hand']);
        $this->assertSame(['seat', 'points', 'roundPoints', 'cards'], array_keys($view['players'][1]));
        $this->assertSame(['round', 'phase', 'settings', 'down', 'dealerSeat', 'turnSeat', 'players', 'hand', 'legal', 'trick', 'lastTrick'], array_keys($view));
        $this->assertSame([['type', 'round', 'dealer']], array_map(array_keys(...), $step->events));
    }

    public function testBotsGuessHandsWithoutLookingAtThem(): void
    {
        $rng = $this->rng(4);
        $state = $this->game()->start([1, 2, 3, 4], [], $rng);
        $me = $state['turn'];
        $other = ($me + 1) % 4;
        $state['voids'][$other] = ['S', 'H'];
        $seen = [];
        $sorted = static function (array $hand): array {
            sort($hand);

            return $hand;
        };
        for ($i = 0; $i < 50; $i++) {
            $guess = SmallHeartsBot::guessHands($state, $rng);
            $this->assertSame($state['hands'][$me], $guess['hands'][$me]);
            $this->assertCount(32, array_unique(array_merge(...$guess['hands'])));
            $this->assertSame([8, 8, 8, 8], array_map(count(...), $guess['hands']));
            foreach ([2, 3] as $step) {
                $seen[$step][implode(' ', $sorted($guess['hands'][($me + $step) % 4]))] = true;
            }
            $this->assertSame([], array_filter($guess['hands'][$other], static fn (string $card): bool => $card[0] === 'S' || $card[0] === 'H'));
        }

        foreach ([2, 3] as $step) {
            $this->assertGreaterThan(40, count($seen[$step]), 'Steeds een andere gok.');
            $this->assertArrayNotHasKey(implode(' ', $sorted($state['hands'][($me + $step) % 4])), $seen[$step]);
        }

        // Andere echte handen, zelfde zichtbare informatie: dan ook hetzelfde antwoord.
        $swapped = $state;
        [$swapped['hands'][($me + 2) % 4], $swapped['hands'][($me + 3) % 4]] = [$state['hands'][($me + 3) % 4], $state['hands'][($me + 2) % 4]];
        $bot = new SmallHeartsBot(INF);
        $this->assertSame($bot->card($state, 9, $this->rng(5)), $bot->card($swapped, 9, $this->rng(5)));
    }

    public function testCountdownGamesFinishAtEveryLevel(): void
    {
        $game = $this->game();
        foreach (['exact', 'past'] as $zero) {
            foreach ([1, 5, 8] as $level) {
                $rng = $this->rng($level);
                $state = $game->start([1, 2, 3], ['end' => '30', 'countdown' => 'on', 'zero' => $zero, 'pit' => 'choose'], $rng);
                for ($i = 0; $i < 6000 && $game->outcome($state) === null; $i++) {
                    $seat = $game->activeSeats($state)[0];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, $level, $rng), $rng);
                }
                $this->assertNotNull($game->outcome($state), "{$zero}, niveau {$level}");
            }
        }
    }

    public function testHigherLevelsTakeFewerPoints(): void
    {
        // Zonder tijdslimiet en met een vaste seed, zodat de uitkomst niet van de drukte op de computer afhangt.
        $game = new SmallHearts(botBudgetMs: INF);
        foreach ([[1, 4, 100], [4, 10, 40]] as [$low, $high, $rounds]) {
            $rng = $this->rng(3);
            $total = [$low => 0, $high => 0];
            for ($i = 0; $i < $rounds; $i++) {
                // Twee tegen twee, om en om op een andere plaats.
                $levels = $i % 2 === 0 ? [$low, $high, $low, $high] : [$high, $low, $high, $low];
                $state = $game->start([0, 1, 2, 3], [], $rng);
                while ($state['round'] === 1 && $game->outcome($state) === null) {
                    $seat = $state['turn'];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, $levels[$seat], $rng), $rng);
                }
                foreach ($state['points'] as $seat => $points) {
                    $total[$levels[$seat]] += $points;
                }
            }
            $this->assertGreaterThan($total[$high], $total[$low], "niveau {$low} tegen {$high}");
        }
    }
}
