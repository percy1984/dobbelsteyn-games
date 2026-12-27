<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\CourtMail;
use Dg\Games\CourtMailBot;
use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;
use InvalidArgumentException;

final class CourtMailTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new CourtMail(botBudgetMs: 3);
    }

    /**
     * Speler 0 (plaats 1) is aan de beurt en heeft twee kaarten; de anderen zitten op plaats 2, 3, ...
     *
     * @param list<list<string>> $hands
     * @param array<string, mixed> $change
     * @return array<string, mixed>
     */
    private function position(array $hands, array $change = [], string $edition = '21-cards'): array
    {
        $state = $this->game()->start(range(1, count($hands)), ['edition' => $edition], $this->rng());

        return [...$state, 'hands' => $hands, 'turn' => 0, 'deck' => ['guard', 'priest', 'guard', 'baron'], ...$change];
    }

    /** @param array<string, mixed> $state */
    private function play(array $state, string $card, ?int $target = null, ?string $guess = null): GameStep
    {
        $move = array_filter(['type' => 'play', 'card' => $card, 'target' => $target, 'guess' => $guess], static fn (mixed $v): bool => $v !== null);

        return (new CourtMail())->applyStep($state, $this->game()->activeSeats($state)[0], $move, $this->rng(), 0);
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

    public function testDealPerEditionAndPlayerCount(): void
    {
        foreach (['16-cards' => [2, 3, 4], '21-cards' => [2, 3, 4, 5, 6]] as $edition => $counts) {
            foreach ($counts as $count) {
                $state = $this->game()->start(range(1, $count), ['edition' => $edition], $this->rng($count));
                $all = [...$state['deck'], ...$state['open'], $state['aside'], ...array_merge(...$state['hands'])];
                $full = CourtMail::fullDeck($edition);
                sort($all);
                sort($full);
                $this->assertSame($full, $all);
                $this->assertCount((int) $edition, $all);
                $this->assertCount($count === 2 ? 3 : 0, $state['open']);
                $this->assertCount(2, $state['hands'][$state['turn']]);
            }
        }
    }

    public function testSixteenCardsIsForAtMostFourPlayers(): void
    {
        $game = new CourtMail();
        $this->assertSame(4, $game->maxPlayersFor($game->normalizeSettings([])));
        $this->assertSame(6, $game->maxPlayersFor($game->normalizeSettings(['edition' => '21-cards'])));

        $this->expectException(InvalidArgumentException::class);
        $game->start([1, 2, 3, 4, 5], [], $this->rng());
    }

    public function testTokensNeededToWin(): void
    {
        $goal = fn (int $count, array $settings): int => $this->game()->view($this->game()->start(range(1, $count), $settings, $this->rng()), 1)['goal'];

        $this->assertSame([7, 5, 4], array_map(static fn (int $n): int => $goal($n, []), [2, 3, 4]));
        $this->assertSame([6, 5, 4, 3, 3], array_map(static fn (int $n): int => $goal($n, ['edition' => '21-cards']), [2, 3, 4, 5, 6]));
        $this->assertSame(1, $goal(6, ['edition' => '21-cards', 'tokens' => 'short']));
    }

    public function testGuard(): void
    {
        $state = $this->position([['guard', 'king'], ['baron'], ['priest']]);
        $hit = $this->play($state, 'guard', 2, 'baron');
        $this->assertSame([false, true, false], $hit->state['out']);
        $this->assertSame(['baron'], $hit->state['discards'][1]);
        $this->assertSame([3], $this->game()->activeSeats($hit->state), 'Wie eruit ligt wordt overgeslagen.');
        $this->assertSame('hit', $hit->events[0]['result']);
        $this->assertSame(['type' => 'out', 'seat' => 2, 'card' => 'baron'], $hit->events[1]);

        $miss = $this->play($state, 'guard', 2, 'princess');
        $this->assertSame([false, false, false], $miss->state['out']);
        $this->assertSame('miss', $miss->events[0]['result']);

        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'target' => 2, 'guess' => 'guard']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'target' => 2, 'guess' => 'niets']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'target' => 2]);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'guess' => 'baron']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'target' => 1, 'guess' => 'baron']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'target' => 9, 'guess' => 'baron']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'baron', 'target' => 2]);
        $this->assertRefused($state, ['type' => 'play', 'card' => ['guard']]);
        $this->assertRefused($state, []);

        $sixteen = $this->position([['guard', 'king'], ['baron'], ['priest']], [], '16-cards');
        $this->assertRefused($sixteen, ['type' => 'play', 'card' => 'guard', 'target' => 2, 'guess' => 'spy']);
    }

    public function testPriestShowsTheCardOnlyToThePlayer(): void
    {
        $step = $this->play($this->position([['priest', 'king'], ['baron'], ['guard']]), 'priest', 2);
        $known = fn (int $seat): array => array_column($this->game()->view($step->state, $seat)['players'], 'known');

        $this->assertSame([null, 'baron', null], $known(1));
        $this->assertSame([null, null, null], $known(2));
        $this->assertSame([null, null, null], $known(3));
        $this->assertStringNotContainsString('baron', json_encode($step->events));

        // Zodra plaats 2 de andere kaart speelt, klopt de kennis nog; speelt hij deze, dan niet meer.
        $this->assertSame(['guard', 'baron'], $this->sorted($step->state['hands'][1], ['guard', 'baron']));
        $kept = $this->play($step->state, 'guard', 3, 'priest')->state;
        $this->assertSame('baron', $kept['known'][0][1]);
        $gone = $this->play($step->state, 'baron', 3)->state;
        $this->assertNull($gone['known'][0][1]);
    }

    /**
     * @param list<string> $hand
     * @param list<string> $order
     * @return list<string>
     */
    private function sorted(array $hand, array $order): array
    {
        usort($hand, static fn (string $a, string $b): int => array_search($a, $order, true) <=> array_search($b, $order, true));

        return $hand;
    }

    public function testBaron(): void
    {
        $won = $this->play($this->position([['baron', 'king'], ['prince'], ['guard']]), 'baron', 2);
        $this->assertSame([false, true, false], $won->state['out']);
        $this->assertSame('won', $won->events[0]['result']);
        $this->assertStringNotContainsString('king', json_encode($won->events));

        $lost = $this->play($this->position([['baron', 'guard'], ['prince'], ['guard']]), 'baron', 2);
        $this->assertSame([true, false, false], $lost->state['out']);
        $this->assertSame(['baron', 'guard'], $lost->state['discards'][0]);
        $this->assertStringNotContainsString('prince', json_encode($lost->events));

        $tie = $this->play($this->position([['baron', 'prince'], ['prince'], ['guard']]), 'baron', 2);
        $this->assertSame([false, false, false], $tie->state['out']);
        $this->assertSame('prince', $tie->state['known'][0][1]);
        $this->assertSame('prince', $tie->state['known'][1][0]);
        $this->assertNull($tie->state['known'][2][0]);
        $this->assertStringNotContainsString('prince', json_encode($tie->events));
    }

    public function testHandmaidProtectsUntilTheNextTurn(): void
    {
        $state = $this->play($this->position([['handmaid', 'king'], ['guard'], ['priest']]), 'handmaid')->state;
        $this->assertTrue($state['safe'][0]);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'guard', 'target' => 1, 'guess' => 'king']);
        $state = $this->play($state, 'guard', 3, 'princess')->state;
        $state = $this->play($state, 'priest', 2)->state;

        $this->assertSame([1], $this->game()->activeSeats($state));
        $this->assertFalse($state['safe'][0]);
    }

    public function testNoEffectWhenEverybodyIsProtected(): void
    {
        $state = $this->position([['guard', 'prince'], ['baron'], ['priest']], ['safe' => [false, true, true]]);
        $this->assertSame([['card' => 'guard', 'targets' => []], ['card' => 'prince', 'targets' => [1]]], $this->game()->view($state, 1)['moves']);
        $this->assertSame([false, false, false], $this->play($state, 'guard')->state['out']);

        // De prins moet dan op jezelf.
        $this->assertRefused($state, ['type' => 'play', 'card' => 'prince']);
        $this->assertSame(['prince', 'guard'], $this->play($state, 'prince', 1)->state['discards'][0]);
    }

    public function testPrince(): void
    {
        $state = $this->position([['prince', 'guard'], ['baron'], ['princess']]);
        $step = $this->play($state, 'prince', 2);
        $this->assertSame(['baron'], $step->state['discards'][1]);
        // Plaats 2 trok 'guard' en daarna in de eigen beurt 'priest'.
        $this->assertSame(['guard', 'priest'], $step->state['hands'][1]);
        $this->assertStringNotContainsString('guard', json_encode($step->events));

        $princess = $this->play($state, 'prince', 3);
        $this->assertSame([false, false, true], $princess->state['out']);
        $this->assertSame(['princess'], $princess->state['discards'][2]);
    }

    public function testPrinceTakesTheCardThatWasSetAsideWhenTheDeckIsEmpty(): void
    {
        $step = $this->play($this->position([['prince', 'baron'], ['guard'], ['priest']], ['deck' => [], 'aside' => 'king']), 'prince', 2);

        // De ronde is afgelopen: plaats 2 heeft nu de koning en wint.
        $ended = $step->events[2];
        $this->assertSame('roundEnded', $ended['type']);
        $this->assertSame([2], $ended['winners']);
        $this->assertSame(['seat' => 2, 'card' => 'king'], $ended['hands'][1]);
    }

    public function testChancellor(): void
    {
        $state = $this->play($this->position([['chancellor', 'baron'], ['guard'], ['guard']], ['deck' => ['king', 'spy', 'priest']]), 'chancellor')->state;
        $this->assertSame('keep', $state['phase']);
        $this->assertSame([1], $this->game()->activeSeats($state));
        $this->assertSame(['baron', 'king', 'spy'], $this->game()->view($state, 1)['hand']);
        $this->assertRefused($state, ['type' => 'play', 'card' => 'baron', 'target' => 2]);
        $this->assertRefused($state, ['type' => 'keep', 'card' => 'king', 'bottom' => ['spy']]);
        $this->assertRefused($state, ['type' => 'keep', 'card' => 'king', 'bottom' => ['spy', 'king']]);
        $this->assertRefused($state, ['type' => 'keep', 'card' => 'princess', 'bottom' => ['spy', 'king']]);
        $this->assertRefused($state, ['type' => 'keep', 'card' => 'king']);

        $step = (new CourtMail())->applyStep($state, 1, ['type' => 'keep', 'card' => 'king', 'bottom' => ['spy', 'baron']], $this->rng(), 0);
        $this->assertSame(['king'], $step->state['hands'][0]);
        $this->assertSame(['spy', 'baron'], $step->state['deck'], 'Plaats 2 trok de priester al.');
        $this->assertSame([['type' => 'kept', 'seat' => 1, 'returned' => 2]], $step->events);

        // Met een kaart op de stapel kies je uit twee en gaat er een terug.
        $one = $this->play($this->position([['chancellor', 'baron'], ['guard'], ['guard']], ['deck' => ['king']]), 'chancellor')->state;
        $this->assertSame(['baron', 'king'], $one['hands'][0]);
        $this->assertSame(1, (new CourtMail())->applyStep($one, 1, ['type' => 'keep', 'card' => 'king', 'bottom' => ['baron']], $this->rng(), 0)->events[0]['returned']);

        // Met een lege stapel gebeurt er niets en is de ronde klaar.
        $empty = $this->play($this->position([['chancellor', 'baron'], ['guard'], ['guard']], ['deck' => []]), 'chancellor');
        $this->assertSame('roundEnded', $empty->events[1]['type']);
    }

    public function testKingSwapsHandsAndWhatPeopleKnow(): void
    {
        $known = [[null, null, null], [null, null, null], ['baron', null, null]]; // plaats 3 zag jouw baron
        $step = $this->play($this->position([['king', 'baron'], ['guard'], ['priest']], ['known' => $known]), 'king', 2);

        $this->assertSame(['guard'], $step->state['hands'][0]);
        $this->assertContains('baron', $step->state['hands'][1]);
        $this->assertSame([null, 'baron', null], $step->state['known'][0]);
        $this->assertSame(['guard', null, null], $step->state['known'][1]);
        $this->assertSame([null, 'baron', null], $step->state['known'][2], 'De bekende baron verhuisde mee.');
    }

    public function testCountessMustBePlayedWithKingOrPrince(): void
    {
        foreach (['king', 'prince'] as $card) {
            $state = $this->position([['countess', $card], ['guard'], ['guard']]);
            $this->assertSame([['card' => 'countess', 'targets' => []]], $this->game()->view($state, 1)['moves']);
            $this->assertRefused($state, ['type' => 'play', 'card' => $card, 'target' => 2]);
        }
        $this->assertCount(2, $this->game()->view($this->position([['countess', 'guard'], ['guard'], ['guard']]), 1)['moves']);
    }

    public function testPlayingThePrincessPutsYouOut(): void
    {
        $step = $this->play($this->position([['princess', 'baron'], ['guard'], ['guard']]), 'princess');

        $this->assertSame([true, false, false], $step->state['out']);
        $this->assertSame(['princess', 'baron'], $step->state['discards'][0]);
    }

    public function testLastPlayerLeftWinsAndStartsTheNextRound(): void
    {
        $step = $this->play($this->position([['guard', 'king'], ['baron']]), 'guard', 2, 'baron');

        $this->assertSame([1, 0], $step->state['tokens']);
        $this->assertSame(2, $step->state['round']);
        $this->assertSame([1], $this->game()->activeSeats($step->state));
        $ended = $step->events[2];
        $this->assertSame([], $ended['hands'], 'Er is niet vergeleken, dus de kaart blijft dicht.');
        $this->assertSame([['seat' => 1, 'round' => 1, 'total' => 1], ['seat' => 2, 'round' => 0, 'total' => 0]], $ended['scores']);
    }

    public function testEqualHighestCardsBothGetAToken(): void
    {
        $step = $this->play($this->position([['handmaid', 'prince'], ['prince'], ['guard']], ['deck' => []]), 'handmaid');

        $this->assertSame([1, 1, 0], $step->state['tokens']);
        $this->assertContains($step->state['players'][$step->state['turn']], [1, 2]);
    }

    public function testSpyBonusOnlyForTheOnlySurvivorWithASpy(): void
    {
        $change = ['deck' => []];
        $one = $this->play($this->position([['spy', 'guard'], ['prince'], ['baron']], $change), 'spy');
        $this->assertSame([1, 1, 0], $one->state['tokens']);
        $this->assertSame(1, $one->events[1]['spy']);

        $two = $this->play($this->position([['spy', 'guard'], ['prince'], ['baron']], [...$change, 'discards' => [[], [], ['spy']]]), 'spy');
        $this->assertSame([0, 1, 0], $two->state['tokens']);

        $dead = $this->play($this->position([['spy', 'guard'], ['prince'], []], [...$change, 'discards' => [[], [], ['spy']], 'out' => [false, false, true]]), 'spy');
        $this->assertSame([1, 1, 0], $dead->state['tokens'], 'Een spion van wie eruit ligt telt niet.');
    }

    public function testGameEndsAtTheGoal(): void
    {
        $step = $this->play($this->position([['guard', 'king'], ['baron']], ['tokens' => [5, 5]]), 'guard', 2, 'baron');

        $this->assertSame(['winners' => [1]], $this->game()->outcome($step->state));
        $this->assertSame([], $this->game()->activeSeats($step->state));
        $this->assertSame('roundEnded', $step->events[count($step->events) - 1]['type']);
    }

    /** Speelt hele spellen en kijkt of een ander ooit een kaart kan zien die hij niet mag zien. */
    public function testNothingPrivateInViewsOrEvents(): void
    {
        $game = $this->game();
        $rng = $this->rng(7);
        $state = $game->start([1, 2, 3, 4, 5], ['edition' => '21-cards'], $rng);
        $viewKeys = ['round', 'phase', 'settings', 'goal', 'deck', 'open', 'turnSeat', 'players', 'hand', 'moves'];
        $eventKeys = [
            'dealt' => ['type', 'round', 'starter'],
            'played' => ['type', 'seat', 'card', 'target', 'guess', 'result'],
            'discarded' => ['type', 'seat', 'card'],
            'kept' => ['type', 'seat', 'returned'],
            'out' => ['type', 'seat', 'card'],
            'roundEnded' => ['type', 'round', 'winners', 'spy', 'hands', 'scores'],
        ];
        $seenTypes = [];
        for ($i = 0; $i < 400 && $game->outcome($state) === null; $i++) {
            foreach ($state['players'] as $p => $seat) {
                $view = $game->view($state, $seat);
                $this->assertSame($viewKeys, array_keys($view));
                $this->assertSame($state['hands'][$p], $view['hand']);
                $this->assertIsInt($view['deck']);
                foreach ($view['players'] as $q => $player) {
                    $this->assertSame(['seat', 'tokens', 'cards', 'out', 'safe', 'discards', 'known'], array_keys($player));
                    if ($player['known'] !== null) {
                        $this->assertContains($player['known'], $state['hands'][$q], 'Kennis moet kloppen.');
                    }
                }
            }
            $seat = $game->activeSeats($state)[0];
            $step = $game->applyStep($state, $seat, $game->botMove($state, $seat, 4, $rng), $rng, 0);
            foreach ($step->events as $event) {
                $this->assertSame($eventKeys[$event['type']], array_keys($event));
                $seenTypes[$event['type']] = true;
            }
            $state = $step->state;
        }
        $this->assertCount(count($eventKeys), $seenTypes);
    }

    public function testBotDoesNotUseHiddenCards(): void
    {
        $bot = new CourtMailBot(INF);
        foreach (range(1, 15) as $seed) {
            $state = $this->game()->start([1, 2, 3, 4], ['edition' => '21-cards'], $this->rng($seed));
            $me = $state['turn'];
            // Andere verdeling van alles wat deze speler niet ziet.
            $other = CourtMailBot::guessWorld($state, $this->rng($seed + 100));
            $this->assertNotSame($state['deck'], $other['deck']);
            $this->assertSame($state['hands'][$me], $other['hands'][$me]);
            // Wat anderen gezien hebben, weet de bot evenmin.
            $other['known'][($me + 1) % 4][($me + 2) % 4] = $other['hands'][($me + 2) % 4][0];
            foreach ([4, 7, 9] as $level) {
                $this->assertSame($bot->move($state, $level, $this->rng(5)), $bot->move($other, $level, $this->rng(5)));
            }
        }
    }

    public function testBotUsesWhatItSaw(): void
    {
        // Met twee spelers wint raden meteen de ronde.
        $state = $this->position([['guard', 'handmaid'], ['baron']], ['known' => [[null, 'baron'], [null, null]]]);

        foreach ([8, 10] as $level) {
            // De eerste worp (100) is: geen fout.
            $this->assertSame(['type' => 'play', 'card' => 'guard', 'target' => 2, 'guess' => 'baron'], (new CourtMail(INF))->botMove($state, 1, $level, $this->errorFree()));
        }
    }

    private function errorFree(): \Dg\Games\Rng
    {
        mt_srand(1);
        $first = true;

        return new \Dg\Games\Rng(static function (int $min, int $max) use (&$first): int {
            if ($first) {
                $first = false;

                return $max;
            }

            return mt_rand($min, $max);
        });
    }

    public function testBotNeverThrowsThePrincessAway(): void
    {
        $state = $this->position([['princess', 'prince'], ['guard'], ['guard']], ['safe' => [false, false, true]]);
        foreach (range(1, 10) as $level) {
            for ($i = 0; $i < 10; $i++) {
                $this->assertSame(2, $this->game()->botMove($state, 1, $level, $this->rng($i))['target']);
            }
        }
    }

    public function testEveryPlayerCountFinishes(): void
    {
        $game = $this->game();
        foreach ([['16-cards', 2], ['16-cards', 4], ['21-cards', 2], ['21-cards', 6]] as [$edition, $count]) {
            $rng = $this->rng($count);
            $state = $game->start(range(1, $count), ['edition' => $edition], $rng);
            for ($i = 0; $i < 3000 && $game->outcome($state) === null; $i++) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, 5, $rng), $rng);
            }
            $this->assertNotNull($game->outcome($state), "{$edition} met {$count}");
        }
    }

    public function testHigherLevelsWinMoreRounds(): void
    {
        // Zonder tijdslimiet en met een vaste seed, zodat de uitkomst niet van de drukte op de computer afhangt.
        $game = new CourtMail(INF);
        foreach ([[1, 4], [4, 7]] as [$low, $high]) {
            $rng = $this->rng(3);
            $tokens = [$low => 0, $high => 0];
            for ($i = 0; $i < 3000; $i++) {
                $levels = $i % 2 === 0 ? [$low, $high, $low, $high] : [$high, $low, $high, $low];
                $state = $game->start([0, 1, 2, 3], [], $rng);
                while ($state['round'] === 1) {
                    $seat = $state['turn'];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, $levels[$seat], $rng), $rng);
                }
                foreach ($state['tokens'] as $seat => $count) {
                    $tokens[$levels[$seat]] += $count;
                }
            }
            $this->assertGreaterThan($tokens[$low], $tokens[$high], "niveau {$high} tegen {$low}");
        }
    }
}
