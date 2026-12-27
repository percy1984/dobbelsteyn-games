<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;
use Dg\Games\Rng;
use Dg\Games\SixthCard;
use Dg\Games\SixthCardBot;

final class SixthCardTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new SixthCard();
    }

    /**
     * @param array<string, string> $settings
     * @return array<string, mixed>
     */
    private function begin(int $players = 3, array $settings = []): array
    {
        return $this->game()->start(range(1, $players), $settings, $this->rng());
    }

    /**
     * Spelers 1, 2, ... met deze handen en rijen.
     *
     * @param list<list<int>> $hands
     * @param list<list<int>> $rows
     * @param array<string, string> $settings
     * @return array<string, mixed>
     */
    private function position(array $hands, array $rows, array $settings = []): array
    {
        return [...$this->begin(count($hands), $settings), 'hands' => $hands, 'rows' => $rows];
    }

    /**
     * Iedereen kiest de eerste kaart van zijn hand.
     *
     * @param array<string, mixed> $state
     */
    private function playFirstCards(array $state): GameStep
    {
        $game = new SixthCard();
        $step = new GameStep($state, []);
        foreach ($state['players'] as $i => $seat) {
            $step = $game->applyStep($step->state, $seat, ['type' => 'choose', 'card' => $state['hands'][$i][0]], $this->rng(), 0);
        }

        return $step;
    }

    public function testPenaltyPoints(): void
    {
        $this->assertSame(171, SixthCard::sum(range(1, 104)));
        $this->assertSame([7, 5, 3, 2, 1], array_map(SixthCard::pointsOf(...), [55, 66, 50, 65, 104]));
    }

    public function testDealsTenCardsAndFourRows(): void
    {
        foreach ([2, 10] as $players) {
            foreach (['all' => 104, 'tactical' => $players * 10 + 4] as $deck => $highest) {
                $state = $this->begin($players, ['deck' => $deck]);
                $cards = [...array_merge(...$state['hands']), ...array_merge(...$state['rows'])];
                $this->assertCount($players * 10 + 4, array_unique($cards));
                $this->assertLessThanOrEqual($highest, max($cards));
                $this->assertCount(10, $state['hands'][0]);
            }
        }
    }

    public function testCardsArePlacedFromLowToHighBehindTheClosestLowerCard(): void
    {
        $step = $this->playFirstCards($this->position([[45, 1], [12, 2], [44, 3]], [[10], [20], [40], [90]]));

        $this->assertSame([[10, 12], [20], [40, 44, 45], [90]], $step->state['rows']);
        $this->assertSame(['revealed', 'placed', 'placed', 'placed'], array_column($step->events, 'type'));
        $this->assertSame([12, 44, 45], array_column($step->events, 'card'));
        $this->assertSame([[1], [2], [3]], $step->state['hands']);
        $this->assertSame([1, 2, 3], $this->game()->activeSeats($step->state));
    }

    public function testTheSixthCardTakesTheRow(): void
    {
        // 50 wordt de vijfde kaart, 51 de zesde.
        $step = $this->playFirstCards($this->position([[51, 1], [50, 2]], [[10], [20], [40, 41, 42, 43], [90]]));

        $this->assertSame([51], $step->state['rows'][2]);
        $this->assertSame([3 + 1 + 1 + 1 + 3, 0], $step->state['points']);
        $this->assertSame(9, $step->events[2]['points']);
        $this->assertSame(9, $step->events[2]['total']);
    }

    public function testALowCardChoosesARowAndThenTheRestIsPlaced(): void
    {
        $step = $this->playFirstCards($this->position([[3, 1], [21, 2]], [[10], [20, 22], [40], [90]]));
        $state = $step->state;

        $this->assertSame('takeRow', $state['phase']);
        $this->assertSame([1], $this->game()->activeSeats($state));
        $this->assertSame([['seat' => 1, 'card' => 3], ['seat' => 2, 'card' => 21]], $this->game()->view($state, 2)['queue']);
        $this->assertSame(['revealed'], array_column($step->events, 'type'));

        foreach ([['type' => 'takeRow', 'row' => 4], ['type' => 'takeRow', 'row' => '1'], ['type' => 'takeRow'], ['type' => 'choose', 'card' => 1]] as $move) {
            try {
                $this->game()->apply($state, 1, $move, $this->rng());
                $this->fail('Zet had geweigerd moeten worden.');
            } catch (InvalidMove) {
                $this->addToAssertionCount(1);
            }
        }

        // Rij 2 (20, 22) weg: 21 gaat nu achter 10.
        $state = $this->game()->apply($state, 1, ['type' => 'takeRow', 'row' => 1], $this->rng());
        $this->assertSame([[10, 21], [3], [40], [90]], $state['rows']);
        $this->assertSame([3 + 5, 0], $state['points']);
        $this->assertSame('choose', $state['phase']);
    }

    public function testAChosenCardIsFinalAndSecret(): void
    {
        $game = $this->game();
        $state = $this->begin();
        $card = $state['hands'][0][4];
        $step = (new SixthCard())->applyStep($state, 1, ['type' => 'choose', 'card' => $card], $this->rng(), 0);

        $this->assertSame([], $step->events);
        $this->assertSame($card, $game->view($step->state, 1)['yourChoice']);
        $other = $game->view($step->state, 2);
        $this->assertNull($other['yourChoice']);
        $this->assertSame([true, false, false], array_column($other['players'], 'chosen'));
        $this->assertSame([2, 3], $game->activeSeats($step->state));
        // De kijk van een ander heeft alleen deze velden, met zijn eigen hand en niets over mijn kaarten.
        $this->assertSame(['round', 'end', 'phase', 'rows', 'players', 'hand', 'yourChoice', 'queue'], array_keys($other));
        $this->assertSame(['seat', 'points', 'roundPoints', 'chosen'], array_keys($other['players'][0]));
        $this->assertSame($state['hands'][1], $other['hand']);
        $this->assertSame([], $other['queue']);

        $this->expectException(InvalidMove::class);
        $game->apply($step->state, 1, ['type' => 'choose', 'card' => $state['hands'][0][5]], $this->rng());
    }

    public function testOnlyCardsFromYourOwnHand(): void
    {
        $state = $this->begin();
        foreach ([$state['hands'][1][0], (string) $state['hands'][0][0], null, 0] as $card) {
            try {
                $this->game()->apply($state, 1, ['type' => 'choose', 'card' => $card], $this->rng());
                $this->fail('Zet had geweigerd moeten worden.');
            } catch (InvalidMove) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testANewRoundIsDealtUntilSomebodyReachesTheLimit(): void
    {
        $last = [...$this->position([[91], [92]], [[10], [20], [40], [90]]), 'points' => [30, 65], 'roundPoints' => [4, 5]];

        $step = $this->playFirstCards($last);
        $this->assertSame(['revealed', 'placed', 'placed', 'roundEnded', 'dealt'], array_column($step->events, 'type'));
        $this->assertSame([['seat' => 1, 'round' => 4, 'total' => 30], ['seat' => 2, 'round' => 5, 'total' => 65]], $step->events[3]['scores']);
        $this->assertSame(2, $step->state['round']);
        $this->assertSame([30, 65], $step->state['points']);
        $this->assertSame([0, 0], $step->state['roundPoints']);

        $step = $this->playFirstCards([...$last, 'points' => [30, 66]]);
        $this->assertSame(['winners' => [1]], $this->game()->outcome($step->state));
        $this->assertSame([], $this->game()->activeSeats($step->state));
    }

    public function testEndAfterAFixedNumberOfRounds(): void
    {
        $rows = [[10], [20], [40], [90]];
        $one = $this->playFirstCards($this->position([[91], [92], [93]], $rows, ['end' => 'one-round']));
        $this->assertSame(['winners' => [1, 2, 3]], $this->game()->outcome($one->state), 'Gelijk laagste totaal: samen winnen.');

        $three = $this->position([[91], [92]], $rows, ['end' => 'three-rounds']);
        $this->assertNull($this->game()->outcome($this->playFirstCards([...$three, 'round' => 2])->state));
        $this->assertNotNull($this->game()->outcome($this->playFirstCards([...$three, 'round' => 3])->state));
    }

    public function testBotsAvoidObviousPenalties(): void
    {
        $random = $this->rng(3);
        // Nooit een fout volgens BotErrors, verder gewoon toeval.
        $careful = new Rng(static fn (int $min, int $max): int => $max === 100 && $min === 1 ? 100 : $random->int($min, $max));
        $rows = [[10], [20], [40, 41, 42, 43, 44], [90]];
        $unseen = array_values(array_diff(range(1, 104), [46, 91], array_merge(...$rows)));
        $bot = new SixthCardBot();

        foreach ([3, 6, 9, 10] as $level) {
            $this->assertSame(91, $bot->card([46, 91], $rows, $unseen, 3, $level, $careful), "Niveau {$level}");
        }
        $this->assertSame(0, $bot->row([[12], [55], [10, 20], [33]], [1], 5, $careful));
    }

    public function testHigherLevelsTakeFewerPoints(): void
    {
        $game = new SixthCard();
        $rng = $this->rng(11);
        $total = [0, 0, 0, 0];
        for ($i = 0; $i < 40; $i++) {
            $state = $game->start([0, 1, 2, 3], ['end' => 'one-round'], $rng);
            while ($game->outcome($state) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, [1, 4, 7, 10][$seat], $rng), $rng);
            }
            foreach ($state['points'] as $seat => $points) {
                $total[$seat] += $points;
            }
        }
        $this->assertGreaterThan($total[1], $total[0], implode(' ', $total));
        $this->assertGreaterThan($total[2], $total[1], implode(' ', $total));
        $this->assertGreaterThan($total[3], $total[2], implode(' ', $total));
    }
}
