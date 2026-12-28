<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Commander;
use Dg\Games\Game;
use Dg\Games\InvalidMove;

final class CommanderTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new Commander();
    }

    /** Het spel zelf draait op de spelcomputer; hier houdt het op zodra iedereen een deck heeft. */
    public function testBotsOfEveryLevelFinishAGameWithLegalMoves(): void
    {
        $state = $this->chosen();
        $this->assertSame('waiting', $state['phase']);
        $this->assertSame([], $this->game()->activeSeats($state));
        $this->assertNull($this->game()->outcome($state));
    }

    /** @return array<string, mixed> twee spelers (1 en 3) met een deck */
    private function chosen(): array
    {
        $game = new Commander();
        $state = $game->start([1, 3], $game->normalizeSettings([]), $this->rng());
        $state = $game->apply($state, 1, ['type' => 'deck', 'deck' => 187], $this->rng());

        return $game->apply($state, 3, ['type' => 'deck', 'deck' => 0], $this->rng());
    }

    /** @return array<string, mixed> een spel waarin plaats 1 iets mag doen */
    private function playing(): array
    {
        return (new Commander())->report($this->chosen(), ['views' => [
            1 => ['input' => ['mine' => true], 'hand' => ['geheim van 1']],
            3 => ['input' => ['mine' => false], 'hand' => ['geheim van 3']],
        ]]);
    }

    public function testBotsGetARandomDeckByThemselves(): void
    {
        $game = new Commander();
        $state = $game->start([0, 1], $game->normalizeSettings([]), $this->rng());
        $this->assertFalse($game->isDue($state, [], [], 0));
        $this->assertTrue($game->isDue($state, [1 => 5], [], 0));
        $state = $game->tick($state, [1 => 5], [], $this->rng(), 0)->state;
        $this->assertSame([0], $game->activeSeats($state));
        $this->assertFalse($game->isDue($state, [1 => 5], [], 0));
    }

    public function testEachPlayerSeesOnlyTheirOwnTable(): void
    {
        $state = $this->playing();
        $game = new Commander();
        $this->assertSame([1], $game->activeSeats($state));
        $this->assertSame(['geheim van 1'], $game->view($state, 1)['table']['hand']);
        $this->assertStringNotContainsString('geheim van 1', json_encode($game->view($state, 3), JSON_THROW_ON_ERROR));
        $this->assertStringNotContainsString($state['key'], json_encode($game->view($state, 3), JSON_THROW_ON_ERROR));
    }

    public function testActionsWaitForTheEngineAndKeepOnlyKnownFields(): void
    {
        $game = new Commander();
        $state = $game->apply($this->playing(), 1, ['type' => 'act', 'do' => 'card', 'id' => 12, 'step' => 3, 'kwaad' => 'x'], $this->rng());
        $state = $game->apply($state, 1, ['type' => 'act', 'ask' => 4, 'pick' => [2, 'x', 0]], $this->rng());
        $this->assertSame([
            ['id' => 1, 'seat' => 1, 'act' => ['do' => 'card', 'id' => 12, 'step' => 3]],
            ['id' => 2, 'seat' => 1, 'act' => ['ask' => 4, 'pick' => [2, 0]]],
        ], $state['queue']);
        $this->assertSame(2, $game->view($state, 1)['pending']);

        $state = $game->report($state, ['taken' => 1]);
        $this->assertSame([2], array_column($state['queue'], 'id'));
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function badMoves(): iterable
    {
        yield 'onbekend' => [['type' => 'act', 'do' => 'cheat']];
        yield 'kaart zonder nummer' => [['type' => 'act', 'do' => 'card']];
        yield 'geen soort' => [['do' => 'ok']];
        yield 'deck tijdens het spel' => [['type' => 'deck', 'deck' => 1]];
    }

    /**
     * @dataProvider badMoves
     * @param array<string, mixed> $move
     */
    public function testBadMovesAreRejected(array $move): void
    {
        $this->expectException(InvalidMove::class);
        (new Commander())->apply($this->playing(), 1, $move, $this->rng());
    }

    public function testAPlayerCannotFloodTheEngine(): void
    {
        $game = new Commander();
        $state = $this->playing();
        for ($i = 0; $i < 20; $i++) {
            $state = $game->apply($state, 1, ['type' => 'act', 'do' => 'ok'], $this->rng());
        }
        $this->expectException(InvalidMove::class);
        $game->apply($state, 1, ['type' => 'act', 'do' => 'ok'], $this->rng());
    }

    public function testTheEngineReportsTheResult(): void
    {
        $game = new Commander();
        $state = $game->report($this->playing(), ['winners' => [3, 9]]);
        $this->assertSame(['winners' => [3]], $game->outcome($state));
        $this->assertSame([], $game->activeSeats($state));
        $this->assertSame($state, $game->report($state, ['winners' => [1]]));

        $broken = $game->report($this->playing(), ['winners' => [], 'problem' => 'restart']);
        $this->assertSame(['winners' => []], $game->outcome($broken));
        $this->assertSame('restart', $game->view($broken, 1)['problem']);
    }

    public function testANameAndFloatingManaReachTheEngine(): void
    {
        $game = new Commander();
        $state = $game->apply($this->playing(), 1, ['type' => 'act', 'ask' => 4, 'name' => ' Sol Ring '], $this->rng());
        $state = $game->apply($state, 1, ['type' => 'act', 'do' => 'mana', 'id' => 4, 'step' => 3], $this->rng());
        $this->assertEquals(
            [['ask' => 4, 'name' => 'Sol Ring'], ['do' => 'mana', 'id' => 4, 'step' => 3]],
            array_column($state['queue'], 'act'),
        );
        $this->expectException(InvalidMove::class);
        $game->apply($state, 1, ['type' => 'act', 'do' => 'mana', 'step' => 3], $this->rng());
    }
}
