<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\BluffPoker;
use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;
use Dg\Games\Rng;

final class BluffPokerTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new BluffPoker();
    }

    /** @param list<int> $values worpen in deze volgorde */
    private function dice(int ...$values): Rng
    {
        return new Rng(static function () use (&$values): int {
            return array_shift($values) ?? throw new \LogicException('Meer worpen dan verwacht.');
        });
    }

    /**
     * Speler 0 (plaats 1) begint.
     *
     * @param array<string, mixed> $settings
     * @param array<string, mixed> $change
     * @return array<string, mixed>
     */
    private function position(int $count = 3, array $settings = [], array $change = []): array
    {
        return [...$this->game()->start(range(1, $count), $settings, $this->rng()), 'starter' => 0, 'turn' => 0, ...$change];
    }

    /**
     * Plaats 1 heeft `$value` gemeld; onder de beker liggen `$dice`, die alleen plaats 1 zag.
     *
     * @param list<int> $dice
     * @param array<string, mixed> $settings
     * @param array<string, mixed> $change
     * @return array<string, mixed>
     */
    private function announced(int $value, array $dice, array $settings = [], array $change = [], int $count = 3): array
    {
        return $this->position($count, $settings, [
            'phase' => 'respond', 'turn' => 1, 'announcer' => 0, 'value' => $value, 'dice' => $dice, 'knows' => [[0], [0], [0]], ...$change,
        ]);
    }

    /** @param array<string, mixed> $state */
    private function move(array $state, array $move, ?Rng $rng = null): GameStep
    {
        return (new BluffPoker())->applyStep($state, $this->game()->activeSeats($state)[0], $move, $rng ?? $this->dice(), 0);
    }

    /** @param array<string, mixed> $state */
    private function assertRefused(array $state, array $move): void
    {
        try {
            $this->move($state, $move, $this->rng());
            $this->fail('Zet had geweigerd moeten worden: ' . json_encode($move));
        } catch (InvalidMove) {
            $this->addToAssertionCount(1);
        }
    }

    public function testRankingOfAllValues(): void
    {
        $values = BluffPoker::values();
        $this->assertCount(56, $values);
        $this->assertCount(56, array_unique($values));
        $this->assertSame([211, 221, 311], array_slice($values, 0, 3));
        $this->assertSame([664, 665, 111, 222, 333, 444, 555, 666], array_slice($values, -8));
        $this->assertSame(642, BluffPoker::valueOf([2, 6, 4]));
        $this->assertSame([555, 666], BluffPoker::announcements(444, []));
        $this->assertSame([], BluffPoker::announcements(666, []));
        $this->assertSame([662, 222], BluffPoker::announcements(661, [2]));
        foreach (BluffPoker::announcements(null, [6, 6]) as $value) {
            $this->assertStringStartsWith('66', (string) $value);
        }
    }

    public function testStarterThrowsAtMostThreeTimesAndTheThirdIsBlind(): void
    {
        $state = $this->position();
        $this->assertRefused($state, ['type' => 'announce', 'value' => 654, 'open' => []]);
        $this->assertRefused($state, ['type' => 'throw', 'dice' => [0, 1]]);
        $this->assertRefused($state, ['type' => 'look']);
        $this->assertRefused($state, ['type' => 'believe']);
        $this->assertRefused($state, ['type' => 'bluff']);

        $all = ['type' => 'throw', 'dice' => [0, 1, 2]];
        $step = $this->move($state, $all, $this->dice(2, 6, 4));
        $this->assertSame([2, 6, 4], array_column($this->game()->view($step->state, 1)['dice'], 'value'));
        $this->assertSame([null, null, null], array_column($this->game()->view($step->state, 2)['dice'], 'value'));
        $step = $this->move($step->state, $all, $this->dice(1, 1, 2));
        $this->assertFalse($step->events[0]['blind']);
        $step = $this->move($step->state, $all, $this->dice(5, 5, 5));
        $this->assertTrue($step->events[0]['blind']);
        $this->assertSame([null, null, null], array_column($this->game()->view($step->state, 1)['dice'], 'value'));
        $this->assertRefused($step->state, $all);
        $this->assertRefused($step->state, ['type' => 'announce', 'value' => 654, 'open' => [0]]);

        $step = $this->move($step->state, ['type' => 'announce', 'value' => 654, 'open' => []]);
        $this->assertTrue($step->events[0]['blind']);
        $this->assertSame([2], $this->game()->activeSeats($step->state));
    }

    public function testDirectionIsChosenWithTheFirstThrow(): void
    {
        $state = $this->position();
        $this->assertTrue($this->game()->view($state, 1)['chooseDirection']);
        $step = $this->move($state, ['type' => 'throw', 'dice' => [0, 1, 2], 'direction' => -1], $this->dice(6, 5, 4));
        $this->assertSame(3, $step->events[0]['next']);
        $this->assertRefused($step->state, ['type' => 'throw', 'dice' => [0, 1, 2], 'direction' => 1]);
        $this->assertRefused($state, ['type' => 'throw', 'dice' => [0, 1, 2], 'direction' => 2]);

        $state = $this->move($step->state, ['type' => 'announce', 'value' => 654, 'open' => []])->state;
        $this->assertSame([3], $this->game()->activeSeats($state));
        $this->assertFalse($this->game()->view($this->position(2), 1)['chooseDirection']);
    }

    public function testAnnouncementMustBeHigher(): void
    {
        $state = $this->move($this->announced(642, [6, 4, 2]), ['type' => 'believe'])->state;
        foreach ([642, 641, 111 + 1, 777, '651', null] as $value) {
            $this->assertRefused($state, ['type' => 'announce', 'value' => $value, 'open' => []]);
        }
        $this->assertRefused($state, ['type' => 'announce', 'value' => 651]);
        $this->assertSame(643, $this->move($state, ['type' => 'announce', 'value' => 643, 'open' => []])->state['value']);
        $this->assertSame(111, $this->move($state, ['type' => 'announce', 'value' => 111, 'open' => []])->state['value']);
    }

    public function testBluffCalled(): void
    {
        // Lager dan gemeld: de melder krijgt het punt.
        $lie = $this->move($this->announced(642, [6, 4, 1]), ['type' => 'bluff']);
        $this->assertSame([1, 0, 0], $lie->state['points']);
        $this->assertSame([[6, 4, 1], 641, false], [$lie->events[0]['dice'], $lie->events[0]['real'], $lie->events[0]['honest']]);
        $this->assertSame([1], $this->game()->activeSeats($lie->state), 'Wie het punt kreeg begint.');
        $this->assertSame([[1, 0, 0], [1, 0, 0]], [$lie->state['shown'], $lie->state['bluffed']]);

        // Gelijk of hoger: wie bluf riep krijgt het.
        foreach ([[6, 4, 2], [1, 1, 1]] as $dice) {
            $true = $this->move($this->announced(642, $dice), ['type' => 'bluff']);
            $this->assertSame([0, 1, 0], $true->state['points']);
            $this->assertSame([2], $this->game()->activeSeats($true->state));
            $this->assertSame([0, 0, 0], $true->state['bluffed']);
        }
    }

    public function testPassingOnBlind(): void
    {
        $state = $this->move($this->announced(642, [6, 4, 2]), ['type' => 'believe'])->state;
        $this->assertSame([], $this->game()->view($state, 2)['throwable'], 'Eerst kijken, dan gooien.');
        $this->assertRefused($state, ['type' => 'throw', 'dice' => [0]]);
        $this->assertRefused($state, ['type' => 'announce', 'value' => 643, 'open' => [0]]);

        $step = $this->move($state, ['type' => 'announce', 'value' => 643, 'open' => []]);
        $this->assertTrue($step->events[0]['blind']);
        $known = fn (int $seat): array => array_column($this->game()->view($step->state, $seat)['dice'], 'value');
        $this->assertSame([[6, 4, 2], [null, null, null], [null, null, null]], [$known(1), $known(2), $known(3)]);
    }

    public function testLookingAndRethrowing(): void
    {
        $state = $this->move($this->announced(642, [6, 4, 2]), ['type' => 'believe'])->state;
        $looked = $this->move($state, ['type' => 'look']);
        $this->assertSame([['type' => 'looked', 'seat' => 2]], $looked->events);
        $this->assertRefused($looked->state, ['type' => 'look']);
        foreach ([[], [3], [0, 0], ['0'], 'x'] as $dice) {
            $this->assertRefused($looked->state, ['type' => 'throw', 'dice' => $dice]);
        }

        $thrown = $this->move($looked->state, ['type' => 'throw', 'dice' => [2, 1]], $this->dice(5, 3));
        $this->assertSame([6, 5, 3], $thrown->state['dice']);
        $this->assertSame(2, $thrown->events[0]['count']);
        // De vorige speler weet nu niets meer zeker: hij kent de gegooide stenen niet.
        $this->assertSame([null, null, null], array_column($this->game()->view($thrown->state, 1)['dice'], 'value'));
        $this->assertRefused($thrown->state, ['type' => 'throw', 'dice' => [0]]);

        $told = $this->move($thrown->state, ['type' => 'announce', 'value' => 653, 'open' => [0]]);
        $this->assertSame([6, null, null], $told->events[0]['dice']);
        $this->assertFalse($told->events[0]['blind']);
        $this->assertSame([6, null, null], array_column($this->game()->view($told->state, 3)['dice'], 'value'));

        // Een open steen gooien: iedereen ziet welke, en hij ligt daarna weer onder de beker.
        $next = $this->move($this->move($told->state, ['type' => 'believe'])->state, ['type' => 'look'])->state;
        $open = $this->move($next, ['type' => 'throw', 'dice' => [0]], $this->dice(1));
        $this->assertSame([0], $open->events[0]['open']);
        $this->assertSame([false, false, false], $open->state['open']);
        $this->assertSame([null, 5, 3], array_column($this->game()->view($open->state, 2)['dice'], 'value'), 'De dichte stenen zijn niet gegooid.');
    }

    public function testRethrowOneByOne(): void
    {
        $state = $this->move($this->announced(642, [6, 4, 2], ['rethrow' => 'one-by-one']), ['type' => 'believe'])->state;
        $state = $this->move($state, ['type' => 'look'])->state;
        $this->assertRefused($state, ['type' => 'throw', 'dice' => [0, 1]]);
        $state = $this->move($state, ['type' => 'throw', 'dice' => [2]], $this->dice(1))->state;
        $this->assertSame([0, 1], $this->game()->view($state, 2)['throwable']);
        $this->assertRefused($state, ['type' => 'throw', 'dice' => [2]]);
        $state = $this->move($state, ['type' => 'throw', 'dice' => [1]], $this->dice(5))->state;
        $this->assertSame([6, 5, 1], $state['dice']);
    }

    public function testTransparentBluffIsPossibleWhenOpenDiceAreTooLow(): void
    {
        $state = $this->announced(654, [2, 1, 6], [], ['open' => [true, true, false], 'phase' => 'turn', 'looked' => true, 'rethrown' => [2]]);
        $this->assertSame([], BluffPoker::announcements(654, [2, 1]));
        $this->assertSame(655, $this->move($state, ['type' => 'announce', 'value' => 655, 'open' => []])->state['value']);
        foreach ([1, 5, 10] as $level) {
            $this->assertSame('announce', $this->game()->botMove($state, 2, $level, $this->rng())['type']);
        }
    }

    public function testBelievedPoker(): void
    {
        $state = $this->move($this->announced(333, [6, 4, 2]), ['type' => 'believe'])->state;
        $this->assertSame('poker', $state['phase']);
        $this->assertSame([null, null, null], array_column($this->game()->view($state, 1)['dice'], 'value'));
        $this->assertRefused($state, ['type' => 'throw', 'dice' => [0]]);
        $this->assertRefused($state, ['type' => 'announce', 'value' => 444, 'open' => []]);
        $all = ['type' => 'throw', 'dice' => [0, 1, 2]];

        // Hoger: de melder krijgt een punt.
        $first = $this->move($state, $all, $this->dice(4, 4, 1));
        $this->assertSame([[4, 4, 1], 2], [$first->events[0]['dice'], $first->events[0]['left']]);
        $this->assertSame([4, 4, 1], array_column($this->game()->view($first->state, 3)['dice'], 'value'));
        $this->assertSame([1, 0, 0], $this->move($first->state, ['type' => 'throw', 'dice' => [2]], $this->dice(4))->state['points']);

        // Gelijk: niemand, en dezelfde speler begint weer.
        $tied = $this->move($state, $all, $this->dice(3, 3, 3));
        $this->assertSame([[0, 0, 0], 2, 0], [$tied->state['points'], $tied->state['round'], $tied->state['turn']]);
        $this->assertSame('tied', $tied->events[1]['type']);

        // Lager of geen poker na drie worpen: zelf een punt.
        $low = $this->move($state, $all, $this->dice(2, 2, 2));
        $this->assertSame('poker', $low->state['phase'], 'Een te lage poker mag je nog verbeteren.');
        $second = $this->move($low->state, $all, $this->dice(1, 2, 3));
        $this->assertSame([0, 1, 0], $this->move($second->state, $all, $this->dice(1, 2, 3))->state['points']);
    }

    public function testNothingIsHigherThanThreeSixes(): void
    {
        $state = $this->announced(666, [1, 2, 3]);
        $this->assertRefused($state, ['type' => 'announce', 'value' => 666, 'open' => []]);
        $this->assertSame('poker', $this->move($state, ['type' => 'believe'])->state['phase']);
        $this->assertSame([1, 0, 0], $this->move($state, ['type' => 'bluff'])->state['points']);
    }

    public function testEliminationUntilOneIsLeft(): void
    {
        $step = $this->move($this->announced(642, [1, 1, 2], ['points' => '3'], ['points' => [2, 0, 0]]), ['type' => 'bluff']);
        $this->assertSame([true, false, false], $step->state['out']);
        $this->assertNull($this->game()->outcome($step->state));
        $this->assertSame([2], $this->game()->activeSeats($step->state), 'De volgende begint als de verliezer eruit ligt.');

        $last = $this->announced(642, [1, 1, 2], ['points' => '3'], ['points' => [2, 0, 3], 'out' => [false, false, true]]);
        $this->assertSame(['winners' => [2]], $this->game()->outcome($this->move($last, ['type' => 'bluff'])->state));
    }

    public function testOneLoser(): void
    {
        $settings = ['points' => '3', 'end' => 'one-loser'];
        $state = $this->move($this->announced(642, [1, 1, 2], $settings, ['points' => [2, 1, 0]]), ['type' => 'bluff'])->state;
        $this->assertSame(['winners' => [2, 3]], $this->game()->outcome($state));
        $this->assertSame([], $this->game()->activeSeats($state));
    }

    /** Speelt hele spellen en kijkt of er ooit een steen te zien is die dat niet mag zijn. */
    public function testNoDiceLeak(): void
    {
        $game = new BluffPoker();
        $keys = [
            'roundStarted' => ['type', 'round', 'starter'],
            'thrown' => ['type', 'seat', 'count', 'open', 'blind', 'next'],
            'looked' => ['type', 'seat'],
            'announced' => ['type', 'seat', 'value', 'blind', 'dice'],
            'believed' => ['type', 'seat'],
            'revealed' => ['type', 'seat', 'announcer', 'value', 'dice', 'real', 'honest'],
            'pokerThrown' => ['type', 'seat', 'dice', 'thrown', 'left'],
            'tied' => ['type', 'value'],
            'penalty' => ['type', 'seat', 'points', 'out'],
        ];
        $seen = [];
        foreach (range(1, 12) as $seed) {
            $rng = $this->rng($seed);
            $state = $game->start([1, 2, 3, 4], ['rethrow' => $seed % 2 ? 'one-throw' : 'one-by-one'], $rng);
            while ($game->outcome($state) === null) {
                foreach ($state['players'] as $p => $seat) {
                    foreach ($game->view($state, $seat)['dice'] as $i => $die) {
                        $may = $state['open'][$i] || in_array($p, $state['knows'][$i], true);
                        $this->assertSame($may ? $state['dice'][$i] : null, $die['value']);
                    }
                }
                $seat = $game->activeSeats($state)[0];
                $step = $game->applyStep($state, $seat, $game->botMove($state, $seat, 1 + ($seed + $seat) % 10, $rng), $rng, 0);
                foreach ($step->events as $event) {
                    $this->assertSame($keys[$event['type']], array_keys($event));
                    $seen[$event['type']] = true;
                    if ($event['type'] === 'announced') {
                        foreach ($event['dice'] as $i => $die) {
                            $this->assertSame($step->state['open'][$i] ? $step->state['dice'][$i] : null, $die);
                        }
                    }
                }
                $state = $step->state;
            }
        }
        $this->assertSame([], array_diff(array_keys($keys), array_keys($seen), ['tied']));
    }

    /** Ligt de enige mens eruit, dan spelen de bots het spel in een keer uit. */
    public function testWholeBotGameStaysFarBelowThePlatformLimit(): void
    {
        $limit = (new \ReflectionClassConstant(\Dg\Lobbies\GameRunner::class, 'MAX_BOT_MOVES'))->getValue();
        $game = $this->game();
        $rng = $this->rng(2);
        $longest = 0;
        for ($i = 0; $i < 6; $i++) {
            $state = $game->start(range(0, 7), ['points' => '10'], $rng);
            for ($moves = 0; $game->outcome($state) === null; $moves++) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, 9, $rng), $rng);
            }
            $longest = max($longest, $moves);
        }
        $this->assertGreaterThan(500, $longest);
        $this->assertLessThan($limit / 2, $longest);
    }

    public function testBotDoesNotUseHiddenDice(): void
    {
        $game = $this->game();
        foreach ([[6, 5, 4], [1, 1, 2]] as $dice) {
            foreach (range(4, 10) as $level) {
                foreach (range(1, 20) as $seed) {
                    $moves[$level . '-' . $seed][] = $game->botMove($this->announced(651, $dice), 2, $level, $this->rng($seed));
                }
            }
        }
        foreach ($moves as $pair) {
            $this->assertSame($pair[0], $pair[1]);
        }
    }

    public function testBotUsesWhatItKnows(): void
    {
        foreach ([[[6, 5, 1], 'believe'], [[6, 4, 1], 'bluff']] as [$dice, $expected]) {
            $state = $this->announced(651, $dice, [], ['knows' => [[0, 1], [0, 1], [0, 1]]]);
            foreach (range(3, 10) as $level) {
                $this->assertSame($expected, $this->game()->botMove($state, 2, $level, $this->rng($level))['type']);
            }
        }
    }

    public function testHigherLevelsWinMoreOften(): void
    {
        $game = $this->game();
        foreach ([[1, 4, 300, 65], [4, 7, 300, 58], [7, 10, 60, 60], [5, 10, 60, 60]] as [$low, $high, $games, $percent]) {
            $rng = $this->rng(5);
            $wins = 0;
            for ($i = 0; $i < $games; $i++) {
                $state = $game->start([0, 1, 2, 3], ['points' => '3'], $rng);
                while ($game->outcome($state) === null) {
                    $seat = $game->activeSeats($state)[0];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, ($seat + $i) % 2 === 0 ? $low : $high, $rng), $rng);
                }
                $wins += ($game->outcome($state)['winners'][0] + $i) % 2;
            }
            $this->assertGreaterThan($percent, 100 * $wins / $games, "niveau {$high} tegen {$low}");
        }
    }
}
