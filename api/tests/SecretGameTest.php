<?php

declare(strict_types=1);

namespace Dg\Tests;

use Dg\ApiException;
use Dg\Games\GameRegistry;
use Dg\Games\Rng;
use Dg\Lobbies\LobbyService;

/** Wat het platform extra doet bij een spel met geheimen (Wolvenuur). */
final class SecretGameTest extends DbTestCase
{
    private LobbyService $lobbies;
    private int $now = 1_700_000_000_000;
    private string $code;
    /** @var list<string> */
    private array $tokens;

    protected function setUp(): void
    {
        parent::setUp();
        $this->lobbies = new LobbyService($this->pdo, GameRegistry::default(), new Rng(static fn (int $min, int $max): int => $max), clock: fn (): int => $this->now);
        $created = $this->lobbies->create('wolvenuur', 'Speler 0', false, null);
        $this->code = $created['lobby']['code'];
        $this->tokens = [$created['token']];
        for ($i = 1; $i < 5; $i++) {
            $this->tokens[] = $this->lobbies->join($this->code, "Speler $i", null)['token'];
        }
    }

    private function play(): void
    {
        $this->lobbies->start($this->code, $this->tokens[0]);
        foreach ($this->tokens as $token) {
            $this->lobbies->setReady($this->code, $token, true);
        }
        $this->pdo->exec('UPDATE lobbies SET countdown_ends_at = NOW(3)');
        $this->lobbies->poll($this->code, $this->tokens[0], null);
    }

    private function poll(int $seat, ?int $since = null): array
    {
        return $this->lobbies->poll($this->code, $this->tokens[$seat], $since);
    }

    public function testChatIsOnlyForTheLobby(): void
    {
        $view = $this->lobbies->sendChat($this->code, $this->tokens[1], 'Hoi');
        $this->assertCount(1, $view['chat']);
        $this->play();
        $this->assertSame([], $this->poll(1)['chat']);
        try {
            $this->lobbies->sendChat($this->code, $this->tokens[1], 'Speler 2 is een wolf');
            $this->fail('Chatten tijdens het spel mag niet.');
        } catch (ApiException $e) {
            $this->assertSame([409, 'chat_closed'], [$e->status, $e->errorCode]);
        }
    }

    public function testAMoveAtNightIsInvisibleToTheOthers(): void
    {
        $this->play();
        foreach ($this->tokens as $token) {
            $this->lobbies->move($this->code, $token, ['type' => 'ready']);
        }
        $this->poll(0);
        // De Sterrenlezer wordt als eerste geroepen.
        $this->now += 9_000;
        $this->poll(0);
        $views = array_map(fn (int $seat): array => $this->poll($seat), range(0, 4));
        $awake = array_keys(array_filter($views, static fn (array $view): bool => $view['gameView']['awake'] !== null));
        $this->assertCount(1, $awake);
        $star = $awake[0];
        $other = $star === 1 ? 2 : 1;
        $version = $views[$other]['version'];

        $target = $views[$star]['gameView']['awake']['targets'][0];
        $answer = $this->lobbies->move($this->code, $this->tokens[$star], ['type' => 'pick', 'target' => $target]);
        $this->assertCount(1, $answer['gameView']['awake']['learned']);
        $this->assertSame(['changed' => false, 'version' => $version], $this->poll($other, $version));

        // Het vaste ritme gaat door, met voor de slaper dezelfde stand.
        $this->now += 1_500;
        $after = $this->poll($other, $version);
        $this->assertSame($version + 1, $after['version']);
        $this->assertSame($views[$other]['gameView']['awake'], $after['gameView']['awake']);
        $this->assertSame($views[$other]['activeSeats'], $after['activeSeats']);
        $this->now += 1_500;
        $this->assertSame($version + 2, $this->poll($other, $version)['version']);
    }
}
