<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\InvalidMove;
use Dg\Games\Rng;
use Dg\Games\Wolvenuur;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class WolvenuurTest extends TestCase
{
    private const NOW = 1_700_000_000_000;

    private Wolvenuur $game;

    protected function setUp(): void
    {
        $this->game = new Wolvenuur();
        mt_srand(1);
    }

    private function rng(): Rng
    {
        return new Rng(static fn (int $min, int $max): int => mt_rand($min, $max));
    }

    /**
     * Een spel met deze rollen op plaats 1, 3, 5, ... Iedereen is een mens, plaats 1 heeft de stem.
     *
     * @param list<string> $roles
     */
    private function newGame(array $roles, array $settings = []): array
    {
        $seats = array_map(static fn (int $i): int => $i * 2 + 1, array_keys($roles));
        $state = $this->game->startStep($seats, $settings, $this->rng(), self::NOW)->state;
        $state['roles'] = array_combine($seats, $roles);

        return $state;
    }

    private function move(array $state, int $seat, string $type, ?int $target = null): array
    {
        return $this->game->applyStep($state, $seat, ['type' => $type, 'target' => $target], $this->rng(), self::NOW)->state;
    }

    /** @param array<int, int> $silent */
    private function tick(array $state, int $now = self::NOW, array $silent = [], array $bots = []): array
    {
        $silent += array_fill_keys(array_diff($state['seats'], array_keys($bots)), 0);

        return $this->game->tick($state, $bots, $silent, $this->rng(), $now)->state;
    }

    /** Laat de lopende fase aflopen. */
    private function expire(array $state, array $bots = []): array
    {
        return $this->tick($state, $state['until'], [], $bots);
    }

    private function until(array $state, string $phase, ?string $awake = null): array
    {
        for ($i = 0; $i < 60; $i++) {
            if ($state['phase'] === $phase && ($awake === null || $state['awake'] === $awake)) {
                return $state;
            }
            if ($state['phase'] === 'roles') {
                foreach ($state['seats'] as $seat) {
                    $state = $this->move($state, $seat, 'ready');
                }
                $state = $this->tick($state);
            } else {
                $state = $this->expire($state);
            }
        }
        $this->fail("Fase $phase $awake niet bereikt.");
    }

    /** De tweede nacht: dan zijn alle rollen in het spel. */
    private function secondNight(array $roles, string $awake, array $settings = []): array
    {
        $state = $this->until($this->newGame($roles, $settings), 'verdict');

        return $this->until($state, 'night', $awake);
    }

    private function assertRefused(callable $fn): string
    {
        try {
            $fn();
        } catch (InvalidMove $e) {
            $this->addToAssertionCount(1);

            return $e->getMessage();
        }
        $this->fail('Verwachtte InvalidMove.');
    }

    private const FIVE = ['wolf', 'stargazer', 'herbalist', 'villager', 'villager'];
    private const NINE = ['shadow', 'wolf', 'stargazer', 'herbalist', 'tracker', 'bellringer', 'wisp', 'villager', 'villager'];

    public function testDeckFitsEveryNumberOfPlayersAndExpansion(): void
    {
        foreach (['off', 'on'] as $twilight) {
            foreach (['off', 'on'] as $curses) {
                for ($players = 5; $players <= 18; $players++) {
                    $deck = Wolvenuur::deck($players, ['twilight' => $twilight, 'curses' => $curses]);
                    $this->assertCount($players, $deck);
                    $wolves = count(array_filter($deck, static fn (string $role): bool => Wolvenuur::team($role) === 'wolves'));
                    $this->assertGreaterThan(0, $wolves);
                    $this->assertLessThan($players, $wolves * 3);
                    $this->assertSame($twilight === 'on', in_array('bellringer', $deck, true));
                    $this->assertSame($curses === 'on' && $players >= 6, in_array('wisp', $deck, true));
                }
            }
        }
    }

    public function testRejectsInvalidSettingsAndPlayerCounts(): void
    {
        $this->assertRejected(fn () => $this->game->normalizeSettings(['tempo' => 'warp']));
        $this->assertRejected(fn () => $this->game->start([1, 2, 3, 4], [], $this->rng()));
        $this->assertRejected(fn () => $this->game->start(range(1, 19), [], $this->rng()));
        $defaults = $this->game->normalizeSettings([]);
        $this->assertSame($defaults, $this->game->normalizeSettings($defaults + ['onbekend' => 'x']));
    }

    private function assertRejected(callable $fn): void
    {
        try {
            $fn();
            $this->fail('Verwachtte InvalidArgumentException.');
        } catch (InvalidArgumentException) {
            $this->addToAssertionCount(1);
        }
    }

    public function testStateSurvivesJson(): void
    {
        $state = $this->secondNight(self::NINE, 'stargazer', ['twilight' => 'on', 'curses' => 'on']);
        $state = $this->move($state, 5, 'pick', 1);
        $this->assertSame($state, json_decode(json_encode($state, JSON_THROW_ON_ERROR), true));
    }

    public function testNightStartsWhenEveryoneHasSeenTheirRole(): void
    {
        $state = $this->newGame(self::FIVE);
        foreach ([1, 3, 5, 7] as $seat) {
            $state = $this->move($state, $seat, 'ready');
        }
        $this->assertSame('roles', $this->tick($state)['phase']);
        $state = $this->tick($this->move($state, 9, 'ready'));
        $this->assertSame('dusk', $state['phase']);
        $this->assertSame('night', $this->game->viewAt($state, 9, self::NOW)['phase']);
    }

    /** De kern van het spel: het scherm van een slaper verandert de hele nacht niet. */
    public function testSleeperSeesExactlyTheSameAllNight(): void
    {
        $state = $this->until($this->newGame(self::NINE, ['twilight' => 'on', 'curses' => 'on']), 'verdict');
        $state = $this->tick($state, $state['until']);
        $this->assertSame('dusk', $state['phase']);
        $sleepers = [11, 13, 15, 17]; // klokkenluider, dwaallicht en dorpelingen worden nooit wakker
        $before = array_map(fn (int $seat): array => $this->game->viewAt($state, $seat, $state['until']), $sleepers);
        $active = $this->game->activeSeats($state);

        $steps = [];
        while ($this->game->isSecret($state)) {
            $now = $state['until'] - 1;
            if ($state['awake'] !== null) {
                $steps[] = $state['awake'];
                foreach ([1, 3, 5, 7, 9] as $seat) {
                    $awake = $this->game->viewAt($state, $seat, $now)['awake'];
                    if ($awake !== null) {
                        $state = $this->move($state, $seat, 'pick', $awake['step'] === 'herbalist' ? 17 : 15);
                    }
                }
            }
            foreach ($sleepers as $i => $seat) {
                $this->assertSame($before[$i], $this->game->viewAt($state, $seat, $now));
            }
            $this->assertSame($active, $this->game->activeSeats($state));
            $state = $this->expire($state);
        }
        $this->assertSame(['stargazer', 'herbalist', 'wolves', 'tracker'], $steps);
        $this->assertSame([15], array_column($state['dead'], 'seat'));
    }

    public function testOnlyTheVoiceHearsTheCalls(): void
    {
        $state = $this->until($this->newGame(self::FIVE), 'night', 'wolves');
        $now = $state['until'] - 22_000;
        $this->assertSame('wake.wolves', array_last_key($this->game->viewAt($state, 1, $now)['cues']));
        foreach ([3, 5, 7, 9] as $seat) {
            $this->assertSame([], $this->game->viewAt($state, $seat, $now)['cues']);
        }
        // Een oude roep wordt na verversen niet herhaald.
        $this->assertSame([], $this->game->viewAt($state, 1, $now + 9_000)['cues']);
    }

    public function testRefusalsAtNightAllSoundTheSame(): void
    {
        $state = $this->secondNight(self::FIVE, 'wolves');
        $messages = [
            $this->assertRefused(fn () => $this->move($state, 9, 'pick', 3)),
            $this->assertRefused(fn () => $this->move($state, 3, 'pick', 9)),
            $this->assertRefused(fn () => $this->move($state, 1, 'pick', 1)),
            $this->assertRefused(fn () => $this->move($state, 9, 'ready')),
        ];
        $this->assertCount(1, array_unique($messages));
    }

    public function testRolesThatAreOutAreStillCalledForAsLong(): void
    {
        $state = $this->secondNight(self::FIVE, 'wolves');
        $state = $this->move($state, 1, 'pick', 3); // de sterrenlezer
        $state = $this->until($state, 'verdict');
        $state = $this->until($state, 'night', 'stargazer');
        $this->assertSame(22_000, $state['until'] - end($state['cues'])['at']);
        $this->assertNull($this->game->viewAt($state, 3, self::NOW)['awake']);
        $this->assertRefused(fn () => $this->move($state, 3, 'pick', 1));
    }

    public function testChoosingEarlyDoesNotShortenTheNight(): void
    {
        $state = $this->until($this->newGame(self::FIVE), 'night', 'stargazer');
        $after = $this->tick($this->move($state, 3, 'pick', 1), $state['until'] - 1);
        $this->assertSame('stargazer', $after['awake']);
    }

    public function testStargazerLearnsButIsFooledByTheShadow(): void
    {
        $state = $this->until($this->newGame(self::NINE), 'night', 'stargazer');
        $wolf = $this->move($state, 5, 'pick', 3);
        $this->assertSame([['seat' => 3, 'value' => true]], $this->game->viewAt($wolf, 5, self::NOW)['awake']['learned']);
        $shadow = $this->move($state, 5, 'pick', 1);
        $this->assertSame([['seat' => 1, 'value' => false]], $this->game->viewAt($shadow, 5, self::NOW)['awake']['learned']);
        $this->assertRefused(fn () => $this->move($shadow, 5, 'pick', 3));
    }

    public function testWolvesSeeEachOtherAndDoNotAttackTheFirstNight(): void
    {
        $state = $this->until($this->newGame(self::NINE), 'night', 'wolves');
        $awake = $this->game->viewAt($state, 1, self::NOW)['awake'];
        $this->assertSame([['seat' => 3, 'pick' => null]], $awake['mates']);
        $this->assertSame([], $awake['targets']);
        $state = $this->until($state, 'dawn');
        $this->assertSame([], $state['dead']);
        $this->assertSame('dawn.first', end($state['cues'])['key']);
    }

    public function testHerbalistSavesTheVictimButNotTwiceInARow(): void
    {
        $state = $this->secondNight(self::FIVE, 'herbalist');
        $state = $this->move($state, 5, 'pick', 7);
        $state = $this->move($this->until($state, 'night', 'wolves'), 1, 'pick', 7);
        $state = $this->until($state, 'dawn');
        $this->assertSame([], $state['dead']);
        $this->assertSame('dawn.quiet', end($state['cues'])['key']);

        $state = $this->until($this->until($state, 'verdict'), 'night', 'herbalist');
        $this->assertNotContains(7, $this->game->viewAt($state, 5, self::NOW)['awake']['targets']);
        $this->assertRefused(fn () => $this->move($state, 5, 'pick', 7));
    }

    public function testTrackerHearsWhoWasAwake(): void
    {
        $state = $this->secondNight(self::NINE, 'tracker');
        foreach ([1 => true, 5 => true, 11 => false, 13 => false, 17 => false] as $target => $expected) {
            $this->assertSame($expected, $this->move($state, 9, 'pick', $target)['learned'][9][$target]);
        }
    }

    public function testVotesStaySecretUntilTheVerdict(): void
    {
        $state = $this->move($this->until($this->newGame(self::FIVE), 'vote'), 1, 'vote', 7);
        $view = $this->game->viewAt($state, 3, self::NOW);
        $this->assertSame([[1], null], [$view['voted'], $view['myVote']]);
        $this->assertStringNotContainsString('"target"', json_encode($view, JSON_THROW_ON_ERROR));
        $this->assertRefused(fn () => $this->move($state, 3, 'vote', 3));
        $this->assertRefused(fn () => $this->move($state, 3, 'vote', 99));
        $this->assertRefused(fn () => $this->move($state, 3, 'vote'));
    }

    public function testTieOrMostlyBlankMeansNobodyLeaves(): void
    {
        $vote = $this->until($this->newGame(self::FIVE), 'vote');
        $tie = $this->tick($this->votes($vote, [1 => 3, 3 => 1, 5 => 1, 7 => 3, 9 => -1]));
        $this->assertSame(['verdict', []], [$tie['phase'], $tie['dead']]);
        $blank = $this->tick($this->votes($vote, [1 => 3, 3 => 1, 5 => 1, 7 => -1, 9 => -1]));
        $this->assertSame([], $blank['dead']);
    }

    /** @param array<int, int> $votes */
    private function votes(array $state, array $votes): array
    {
        foreach ($votes as $seat => $target) {
            $state = $this->move($state, $seat, 'vote', $target);
        }

        return $state;
    }

    public function testEarlierVotesStayAvailableToEveryone(): void
    {
        $state = $this->until($this->newGame(self::FIVE), 'vote');
        $this->assertSame([], $this->game->viewAt($state, 3, self::NOW)['rounds']);
        $state = $this->tick($this->votes($state, [1 => 3, 3 => 1, 5 => 1, 7 => 3, 9 => -1]));
        $votes = static fn (array $list): array => array_map(static fn (int $seat, ?int $target): array => ['seat' => $seat, 'target' => $target], array_keys($list), $list);
        $first = ['day' => 1, 'seat' => null, 'votes' => $votes([1 => 3, 3 => 1, 5 => 1, 7 => 3, 9 => null])];
        $this->assertSame([$first], $this->game->viewAt($state, 3, self::NOW)['rounds']);

        // Vannacht valt speler 3; bij de volgende stemming is nog te zien op wie die stemde.
        $state = $this->move($this->until($state, 'night', 'wolves'), 1, 'pick', 3);
        $state = $this->until($state, 'vote');
        $this->assertSame([3], array_column($state['dead'], 'seat'));
        foreach ([1, 3, 9] as $seat) {
            $this->assertSame([$first], $this->game->viewAt($state, $seat, self::NOW)['rounds']);
        }
        $state = $this->tick($this->votes($state, [1 => 9, 5 => 9, 7 => 9, 9 => 1]));
        $this->assertSame([$first, ['day' => 2, 'seat' => 9, 'votes' => $votes([1 => 9, 5 => 9, 7 => 9, 9 => 1])]], $this->game->viewAt($state, 5, self::NOW)['rounds']);

        // Een spel dat al liep voor de rondes bewaard werden.
        unset($state['rounds']);
        $this->assertSame([], $this->game->viewAt($state, 5, self::NOW)['rounds']);
    }

    public function testBellringerCountsTwice(): void
    {
        $roles = ['wolf', 'bellringer', 'villager', 'villager', 'villager', 'villager'];
        $state = $this->until($this->newGame($roles), 'vote');
        $state = $this->tick($this->votes($state, [1 => 3, 3 => 5, 5 => 3, 7 => 5, 9 => -1, 11 => -1]));
        $this->assertSame([5], array_column($state['dead'], 'seat'));
    }

    public function testVillageWinsWhenTheLastWolfLeaves(): void
    {
        $state = $this->until($this->newGame(self::FIVE), 'vote');
        $state = $this->tick($this->votes($state, [1 => 3, 3 => 1, 5 => 1, 7 => 1, 9 => 1]));
        $this->assertSame(['winners' => [3, 5, 7, 9]], $this->game->outcome($state));
        $this->assertSame([], $this->game->activeSeats($state));
        $this->assertSame('wolf', $this->game->viewAt($state, 9, self::NOW)['players'][0]['role']);
        $this->assertFalse($this->game->isDue($state, [], [1 => 0], self::NOW + 999_999));
    }

    public function testWolvesWinAtHalf(): void
    {
        $state = $this->until($this->newGame(self::FIVE), 'vote');
        $state = $this->tick($this->votes($state, [1 => 9, 3 => 9, 5 => 9, 7 => 9, 9 => 1]));
        $state = $this->move($this->until($state, 'night', 'wolves'), 1, 'pick', 7);
        $state = $this->until($state, 'vote');
        $state = $this->tick($this->votes($state, [1 => 5, 3 => 5, 5 => 1]));
        $this->assertSame(['winners' => [1]], $this->game->outcome($state));
    }

    public function testWispWinsAloneWhenVotedOut(): void
    {
        $state = $this->until($this->newGame(self::NINE), 'vote');
        $state = $this->tick($this->votes($state, array_fill_keys([1, 3, 5, 7, 9, 11, 15, 17], 13) + [13 => 1]));
        $this->assertSame(['winners' => [13]], $this->game->outcome($state));
    }

    public function testHiddenRolesStayHiddenUntilTheEnd(): void
    {
        foreach (['role' => 'villager', 'hidden' => null] as $setting => $expected) {
            $state = $this->until($this->newGame(self::FIVE, ['reveal' => $setting]), 'vote');
            $state = $this->tick($this->votes($state, [1 => 9, 3 => 9, 5 => 9, 7 => 9, 9 => 1]));
            $players = array_column($this->game->viewAt($state, 3, self::NOW)['players'], 'role', 'seat');
            $this->assertSame([$expected, null], [$players[9], $players[1]]);
        }
    }

    public function testGameStandsStillWhenTheVoiceIsGone(): void
    {
        $state = $this->until($this->newGame(self::FIVE), 'night', 'wolves');
        $start = $state['until'] - 22_000;
        $this->assertRefused(fn () => $this->move($state, 9, 'voice'));
        $this->assertTrue($this->game->isDue($state, [], [1 => 11_000, 9 => 0], $start + 2_000));
        $state = $this->tick($state, $start + 2_000, [1 => 11_000]);
        $this->assertTrue($this->game->viewAt($state, 9, $start)['paused']);
        $this->assertFalse($this->game->isDue($state, [], [1 => 60_000, 9 => 0], $start + 99_000));

        // Een ander neemt de stem over; die roept de wolven nog eens.
        $state = $this->tick($this->move($state, 9, 'voice'), $start + 100_000, [1 => 90_000]);
        $view = $this->game->viewAt($state, 9, $start + 100_000);
        $this->assertSame([false, 'wake.wolves'], [$view['paused'], array_last_key($view['cues'])]);
        $this->assertSame($start + 120_000, $state['until']);
    }

    public function testVoiceMovesToAHumanWhenABotTakesTheSeat(): void
    {
        $state = $this->tick($this->newGame(self::FIVE));
        $this->assertSame(1, $state['voice']);
        $this->assertSame(3, $this->tick($state, self::NOW, [], [1 => 5])['voice']);
    }

    /** @return iterable<string, array{int, int}> */
    public static function botGames(): iterable
    {
        foreach ([5, 8, 12, 18] as $players) {
            foreach ([1, 5, 10] as $level) {
                yield "$players spelers, niveau $level" => [$players, $level];
            }
        }
    }

    /** Een mens die niets doet en verder bots: het spel loopt altijd af. */
    #[DataProvider('botGames')]
    public function testGameWithBotsAlwaysEnds(int $players, int $level): void
    {
        for ($seed = 1; $seed <= 10; $seed++) {
            mt_srand($seed);
            $seats = range(0, $players - 1);
            $state = $this->game->start($seats, ['twilight' => 'on', 'curses' => 'on'], $this->rng());
            $state = $this->move($state, 0, 'ready');
            $bots = array_fill_keys(array_slice($seats, 1), $level);
            $now = self::NOW;
            for ($i = 0; $i < 1000 && $this->game->outcome($state) === null; $i++) {
                $state = $this->tick($state, $now, [], $bots);
                $now = $state['until'] ?? $now;
            }
            $this->assertNotNull($this->game->outcome($state));
        }
    }
}

/** De sleutel van de laatste roep. @param list<array{key: string}> $cues */
function array_last_key(array $cues): ?string
{
    return $cues === [] ? null : end($cues)['key'];
}
