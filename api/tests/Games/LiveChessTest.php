<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\InvalidMove;
use Dg\Games\LiveBoard;
use Dg\Games\LiveChess;
use Dg\Games\Rng;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

/**
 * De klok, de opdrachten en het einde van Schaken zonder beurten. Geen `GameContractTestCase`: die speelt
 * beurten uit, en die zijn er hier niet.
 */
final class LiveChessTest extends TestCase
{
    private const NOW = 1_700_000_000_000;

    private function rng(int $seed = 1): Rng
    {
        mt_srand($seed);

        return new Rng(static fn (int $min, int $max): int => mt_rand($min, $max));
    }

    /**
     * Een spel waarvan de klok op `NOW` ging lopen; plaats 1 is wit, plaats 2 zwart.
     *
     * @return array<string, mixed>
     */
    private function running(string $speed = 'normal'): array
    {
        $state = (new LiveChess())->startStep([1, 2], ['speed' => $speed], $this->rng(), self::NOW - LiveChess::COUNTDOWN_MS)->state;
        $state['players'] = [1, 2];

        return $this->tick($state, 0);
    }

    /**
     * @param array<string, mixed> $state
     * @param array<int, int> $silent
     * @return array<string, mixed>
     */
    private function tick(array $state, int $ms, array $silent = [1 => 0, 2 => 0]): array
    {
        return (new LiveChess())->tick($state, [], $silent, $this->rng(), self::NOW + $ms)->state;
    }

    /** @param array<string, mixed> $state */
    private function order(array $state, int $seat, string $from, string $to, int $ms): array
    {
        foreach ($state['pieces'] as $id => $piece) {
            if (LiveBoard::name($piece['square']) === $from) {
                return (new LiveChess())->applyStep($state, $seat, ['type' => 'order', 'piece' => $id, 'to' => $to], $this->rng(), self::NOW + $ms)->state;
            }
        }
        $this->fail("Geen stuk op $from.");
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array{string, string, string}> $pieces kleur, soort, veld
     */
    private function with(array $state, array $pieces): array
    {
        $state['pieces'] = array_map(static fn (array $p): array => LiveBoard::piece($p[0] === 'w' ? 0 : 1, $p[1], LiveBoard::square($p[2])), $pieces);

        return $state;
    }

    private function assertRefused(callable $fn): void
    {
        try {
            $fn();
        } catch (InvalidMove) {
            $this->addToAssertionCount(1);

            return;
        }
        $this->fail('Dit had geweigerd moeten worden.');
    }

    public function testStartState(): void
    {
        $game = new LiveChess();
        $state = $game->start([4, 7], $game->normalizeSettings([]), $this->rng());
        $this->assertSame($state, json_decode(json_encode($state, JSON_THROW_ON_ERROR), true));
        $this->assertCount(32, $state['pieces']);
        $this->assertEqualsCanonicalizing([4, 7], $game->activeSeats($state));
        $this->assertIsArray(json_decode(json_encode($game->view($state, 4), JSON_THROW_ON_ERROR), true));
    }

    public function testSettings(): void
    {
        $game = new LiveChess();
        $this->assertSame(['speed' => 'normal'], $game->normalizeSettings(['onbekend' => 1]));
        $this->expectException(InvalidArgumentException::class);
        $game->normalizeSettings(['speed' => 'warp']);
    }

    public function testFastGamesPollMoreOften(): void
    {
        $this->assertSame([500, 250], [(new LiveChess())->pollMs($this->running()), (new LiveChess())->pollMs($this->running('fast'))]);
    }

    public function testCountdownBeforeTheClockRuns(): void
    {
        $game = new LiveChess();
        $state = $game->startStep([1, 2], [], $this->rng(), self::NOW)->state;
        $this->assertFalse($game->isDue($state, [], [1 => 0, 2 => 0], self::NOW + 2999));
        $this->assertSame(1000, $game->viewAt($state, 1, self::NOW + 2000)['clock']['resumeIn']);
        $this->assertRefused(fn () => $game->applyStep($state, 1, ['type' => 'order', 'piece' => 8, 'to' => 'a3'], $this->rng(), self::NOW + 1000));
        // Een opdracht vlak na het aftellen telt ook als er nog geen poll was.
        $early = $game->applyStep($state, $state['players'][0], ['type' => 'order', 'piece' => 8, 'to' => 'a3'], $this->rng(), self::NOW + 3100)->state;
        $this->assertSame(100, $early['pieces'][8]['order']['start']);
        // Een late poll kost geen speeltijd: de klok loopt vanaf het einde van het aftellen.
        $state = $game->tick($state, [], [1 => 0, 2 => 0], $this->rng(), self::NOW + 3400)->state;
        $this->assertSame(400, $game->viewAt($state, 1, self::NOW + 3400)['clock']['time']);
    }

    public function testBothPlayersMoveAtTheSameTime(): void
    {
        $state = $this->order($this->running(), 1, 'e2', 'e4', 100);
        $state = $this->order($state, 2, 'e7', 'e5', 150);
        $state = $this->order($state, 1, 'g1', 'f3', 200);
        $this->assertSame(3, $state['seq']);
        $state = $this->tick($state, 3000);
        $squares = array_map(static fn (array $piece): string => LiveBoard::name($piece['square']), $state['pieces']);
        $this->assertContains('e4', $squares);
        $this->assertContains('e5', $squares);
        $this->assertContains('f3', $squares);
    }

    public function testBadOrders(): void
    {
        $game = new LiveChess();
        $state = $this->running();
        $try = fn (int $seat, array $move) => fn () => $game->applyStep($state, $seat, $move, $this->rng(), self::NOW + 50);
        foreach ([['piece' => 99, 'to' => 'e4'], ['piece' => '8', 'to' => 'a3'], ['piece' => 24, 'to' => 'a6'], ['piece' => 8, 'to' => ['a3']], ['piece' => 8, 'to' => "a3\n"], ['piece' => 8, 'to' => 'b3'], ['piece' => 8], []] as $move) {
            $this->assertRefused($try(1, ['type' => 'order', ...$move]));
        }
        $this->assertRefused($try(1, ['type' => 'dans']));
        $this->assertRefused($try(9, ['type' => 'resign']));
        $busy = $this->order($state, 1, 'e2', 'e4', 0);
        $this->assertRefused(fn () => $this->order($busy, 1, 'e2', 'e3', 500));
    }

    public function testCapturingTheKingWins(): void
    {
        $game = new LiveChess();
        $state = $this->with($this->running(), [['w', 'k', 'a1'], ['w', 'r', 'h1'], ['b', 'k', 'h8'], ['b', 'p', 'c7']]);
        $state = $this->order($state, 1, 'h1', 'h8', 0);
        $step = $game->tick($state, [], [1 => 0, 2 => 0], $this->rng(), self::NOW + 9000);
        $this->assertSame(['winners' => [1]], $game->outcome($step->state));
        $this->assertSame(['captured', 'ended'], array_column($step->events, 'type'));
        $this->assertSame([[], ['k']], $step->state['captured']);
        $this->assertSame([], $game->activeSeats($step->state));
        $this->assertFalse($game->isDue($step->state, [2 => 5], [1 => 99_999], self::NOW + 99_999));
        // De klok staat stil op het moment van de slag.
        $this->assertSame(6500, $game->viewAt($step->state, 1, self::NOW + 60_000)['clock']['time']);
        $this->assertRefused(fn () => $game->applyStep($step->state, 1, ['type' => 'resign'], $this->rng(), self::NOW + 9000));
    }

    public function testResigningAfterTheKingFellChangesNothing(): void
    {
        $state = $this->with($this->running(), [['w', 'k', 'a1'], ['w', 'r', 'h1'], ['b', 'k', 'h8'], ['b', 'p', 'c7']]);
        $state = $this->order($state, 1, 'h1', 'h8', 0);
        $step = (new LiveChess())->applyStep($state, 1, ['type' => 'resign'], $this->rng(), self::NOW + 6600);
        $this->assertSame(['reason' => 'king', 'winner' => 1], $step->state['end']);
        $this->assertSame(['captured', 'ended'], array_column($step->events, 'type'));
    }

    public function testKingsCapturedAtTheSameMomentIsADraw(): void
    {
        $state = $this->with($this->running(), [['w', 'k', 'a1'], ['w', 'r', 'h4'], ['b', 'k', 'h8'], ['b', 'r', 'a5']]);
        $state = $this->order($state, 1, 'h4', 'h8', 0);
        $state = $this->order($state, 2, 'a5', 'a1', 0);
        $this->assertSame(['reason' => 'bothKings', 'winner' => null], $this->tick($state, 9000)['end']);
    }

    public function testDraws(): void
    {
        $this->assertNull($this->tick($this->running(), 119_999)['end']);
        $end = $this->tick($this->running(), 125_000);
        $this->assertSame(['reason' => 'quiet', 'winner' => null], $end['end']);
        $this->assertSame(120_000, $end['clock']['at']);
        $this->assertNull($this->tick($this->running('slow'), 299_999)['end']);
        $this->assertSame('quiet', $this->tick($this->running('slow'), 300_000)['end']['reason']);

        $state = $this->with($this->running(), [['w', 'k', 'a1'], ['b', 'k', 'h8'], ['b', 'p', 'a2']]);
        $this->assertSame('onlyKings', $this->tick($this->order($state, 1, 'a1', 'a2', 0), 1000)['end']['reason']);
    }

    public function testResigningAlsoWorksWhileTheClockStands(): void
    {
        $game = new LiveChess();
        $paused = $this->tick($this->running(), 5000, [1 => 0, 2 => 4500]);
        foreach ([$this->running(), $paused] as $state) {
            $this->assertSame(['reason' => 'resigned', 'winner' => 2], $game->applyStep($state, 1, ['type' => 'resign'], $this->rng(), self::NOW + 5000)->state['end']);
        }
    }

    public function testClockStopsWhenSomeoneIsGoneAndCountsDownAfterwards(): void
    {
        $game = new LiveChess();
        $state = $this->order($this->running(), 1, 'a2', 'a4', 0);
        // Speler 2 is voor het laatst gezien op 1000; vanaf 5000 stond de klok dus stil, ook al kijkt er pas iemand op 60.000.
        $state = $this->tick($state, 60_000, [1 => 0, 2 => 59_000]);
        $this->assertSame(['at' => 5000, 'since' => null, 'resumeAt' => null, 'waitFor' => 2], $state['clock']);
        $this->assertFalse($game->isDue($state, [], [1 => 0, 2 => 70_000], self::NOW + 71_000));

        $state = $this->tick($state, 80_000);
        $this->assertSame([self::NOW + 83_000, null], [$state['clock']['resumeAt'], $state['clock']['waitFor']]);
        // Tijdens het aftellen weer weg: opnieuw wachten.
        $gone = $this->tick($state, 82_000, [1 => 4100, 2 => 0]);
        $this->assertSame([null, 1], [$gone['clock']['resumeAt'], $gone['clock']['waitFor']]);

        $state = $this->tick($state, 83_100);
        $this->assertSame(5100, $game->viewAt($state, 1, self::NOW + 83_100)['clock']['time']);
    }

    public function testNotDueWhenNothingHappens(): void
    {
        $game = new LiveChess();
        $state = $this->order($this->running(), 1, 'e2', 'e4', 0);
        $silent = [1 => 0, 2 => 0];
        $this->assertFalse($game->isDue($state, [], $silent, self::NOW + 499));
        $this->assertTrue($game->isDue($state, [], $silent, self::NOW + 500));
        $this->assertTrue($game->isDue($state, [2 => 5], $silent, self::NOW + 10));
    }

    public function testStrongerBotsWin(): void
    {
        foreach ([[1, 4], [4, 7], [7, 10]] as [$low, $high]) {
            $game = new LiveChess();
            $rng = $this->rng(2);
            $points = 0.0;
            for ($i = 0; $i < 12; $i++) {
                $state = $game->start([0, 1], ['speed' => 'normal'], $rng);
                $bots = [$i % 2 => $high, 1 - $i % 2 => $low];
                for ($now = 0; $now < 1_800_000 && $state['end'] === null; $now += 500) {
                    if ($game->isDue($state, $bots, [], $now)) {
                        $state = $game->tick($state, $bots, [], $rng, $now)->state;
                    }
                }
                $this->assertNotNull($state['end']);
                $points += $state['end']['winner'] === null ? 0.5 : ($state['end']['winner'] === $i % 2 ? 1 : 0);
            }
            $this->assertGreaterThanOrEqual(8.5, $points, "niveau $high tegen $low");
        }
    }
}
