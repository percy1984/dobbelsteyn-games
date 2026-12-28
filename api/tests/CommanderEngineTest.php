<?php

declare(strict_types=1);

namespace Dg\Tests;

use Dg\Config;
use Dg\Games\GameRegistry;
use Dg\Lobbies\CommanderEngine;
use Dg\Lobbies\LobbyService;

/** De spelcomputer haalt potjes op, meldt standen en krijgt de acties van spelers. */
final class CommanderEngineTest extends DbTestCase
{
    private LobbyService $lobbies;
    private CommanderEngine $engine;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo->exec('DELETE FROM commander_engine');
        $this->lobbies = new LobbyService($this->pdo, GameRegistry::default());
        $this->engine = new CommanderEngine($this->pdo, GameRegistry::default());
    }

    /** @return array{string, string} lobbycode en token van een spel tegen een bot, na de aftelling */
    private function game(): array
    {
        $created = $this->lobbies->create('commander', 'Anna', false, null);
        [$code, $token] = [$created['lobby']['code'], $created['token']];
        $this->lobbies->addBot($code, $token, 8);
        $this->lobbies->start($code, $token);
        $this->pdo->exec('UPDATE lobbies SET countdown_ends_at = NOW(3) - INTERVAL 1 SECOND');
        $this->lobbies->poll($code, $token, null);

        return [$code, $token];
    }

    public function testDecksAreKeptAndOnlineFollowsTheLastSign(): void
    {
        $this->assertSame(['online' => false, 'decks' => []], $this->engine->decks());
        $this->engine->sync(['decksHash' => 'abc', 'decks' => [['id' => 1, 'name' => 'Één']]]);
        $this->assertSame('abc', $this->engine->sync([])['decksHash']);
        $this->assertSame(['online' => true, 'decks' => [['id' => 1, 'name' => 'Één']]], $this->engine->decks());
        $this->pdo->exec('UPDATE commander_engine SET seen_at = NOW(3) - INTERVAL 1 MINUTE');
        $this->assertFalse($this->engine->online());
    }

    public function testAWholeGameThroughTheEngine(): void
    {
        [$code, $token] = $this->game();
        $this->assertSame([], $this->engine->sync([])['games'], 'Anna moet nog een deck kiezen.');

        $view = $this->lobbies->move($code, $token, ['type' => 'deck', 'deck' => 187]);
        $this->assertSame('waiting', $view['gameView']['phase']);
        [$game] = $this->engine->sync([])['games'];
        $this->assertSame([187, 0], array_column($game['seats'], 'deck'));
        $this->assertSame([true, false], array_column($game['seats'], 'human'));
        $this->assertSame(8, $game['seats'][1]['level']);
        $this->assertLessThan(5, $game['idle']);
        $this->pdo->exec('UPDATE seats SET last_seen_at = NOW(3) - INTERVAL 10 MINUTE');
        $this->assertGreaterThanOrEqual(600, $this->engine->sync([])['games'][0]['idle']);

        $report = ['key' => $game['key'], 'code' => $code];
        $this->engine->sync(['games' => [$report + ['views' => [0 => ['input' => ['mine' => true], 'turn' => 1]]]]]);
        $poll = $this->lobbies->poll($code, $token, $view['version']);
        $this->assertSame(1, $poll['gameView']['table']['turn']);
        $this->assertSame([0], $poll['activeSeats']);

        $this->lobbies->move($code, $token, ['type' => 'act', 'do' => 'ok', 'step' => 1]);
        [$game] = $this->engine->sync([])['games'];
        $this->assertEquals([['id' => 1, 'seat' => 0, 'act' => ['do' => 'ok', 'step' => 1]]], $game['queue']);
        $this->assertSame([], $this->engine->sync(['games' => [$report + ['taken' => 1]]])['games'][0]['queue']);

        $this->assertSame([], $this->engine->sync(['games' => [$report + ['winners' => [0]]]])['games']);
        $poll = $this->lobbies->poll($code, $token, null);
        $this->assertSame('finished', $poll['status']);
        $this->assertSame(['winners' => [0]], $poll['result']);
    }

    public function testAReportForAnotherGameIsIgnored(): void
    {
        [$code, $token] = $this->game();
        $version = $this->lobbies->move($code, $token, ['type' => 'deck', 'deck' => 0])['version'];
        $this->engine->sync(['games' => [
            ['key' => 'oud', 'code' => $code, 'winners' => [0]],
            ['key' => 'oud', 'code' => 'ZZZZ', 'winners' => [0]],
        ]]);
        $this->assertSame(['changed' => false, 'version' => $version], $this->lobbies->poll($code, $token, $version));
    }

    public function testTheTokenComesFromTheConfigOrTheMigrationToken(): void
    {
        $this->assertNull((new Config([]))->engineToken());
        $migrate = str_repeat('m', 40);
        $derived = (new Config(['migrate_token' => $migrate]))->engineToken();
        $this->assertSame(64, strlen((string) $derived));
        $this->assertNotSame($migrate, $derived);
        $this->assertSame(str_repeat('e', 32), (new Config(['migrate_token' => $migrate, 'engine_token' => str_repeat('e', 32)]))->engineToken());
    }
}
