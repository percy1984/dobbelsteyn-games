<?php

declare(strict_types=1);

namespace Dg\Lobbies;

use Dg\ApiException;
use Dg\Games\Commander;
use Dg\Games\GameRegistry;
use Dg\Games\Rng;
use PDO;
use Throwable;

/**
 * Het koppelpunt voor de spelcomputer van Commander. Die belt zelf naar de site (er staat thuis dus geen
 * poort open): hij meldt nieuwe standen en krijgt terug welke potjes er lopen en wat spelers doen.
 */
final class CommanderEngine
{
    /** Zo lang na het laatste teken van leven noemen we de spelcomputer nog bereikbaar. */
    public const ONLINE_SECONDS = 20;

    private readonly GameRunner $runner;

    public function __construct(private readonly PDO $pdo, GameRegistry $games)
    {
        $this->runner = new GameRunner($pdo, $games, new Rng());
    }

    /**
     * @param array<string, mixed> $body
     * @return array{decksHash: string, games: list<array<string, mixed>>}
     */
    public function sync(array $body): array
    {
        $this->seen($body);
        foreach (is_array($body['games'] ?? null) ? $body['games'] : [] as $report) {
            if (is_array($report) && is_string($report['key'] ?? null)) {
                $this->report($report);
            }
        }

        return [
            'decksHash' => (string) $this->pdo->query('SELECT decks_hash FROM commander_engine WHERE id = 1')->fetchColumn(),
            'games' => $this->games(),
        ];
    }

    /** @return array{online: bool, decks: list<array<string, mixed>>} */
    public function decks(): array
    {
        return ['online' => $this->online()] + ['decks' => json_decode((string) ($this->row()['decks'] ?? '[]'), true) ?: []];
    }

    public function online(): bool
    {
        return (int) ($this->row()['online'] ?? 0) === 1;
    }

    /** @return array<string, mixed>|null */
    private function row(): ?array
    {
        $row = $this->pdo->query('SELECT decks, seen_at > NOW(3) - INTERVAL ' . self::ONLINE_SECONDS . ' SECOND AS online FROM commander_engine WHERE id = 1')->fetch();

        return $row === false ? null : $row;
    }

    /** @param array<string, mixed> $body */
    private function seen(array $body): void
    {
        $this->pdo->exec("INSERT INTO commander_engine (id, seen_at, decks) VALUES (1, NOW(3), '[]') ON DUPLICATE KEY UPDATE seen_at = NOW(3)");
        if (is_array($body['decks'] ?? null) && is_string($body['decksHash'] ?? null)) {
            $this->pdo->prepare('UPDATE commander_engine SET decks = ?, decks_hash = ? WHERE id = 1')->execute([
                json_encode($body['decks'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                substr($body['decksHash'], 0, 64),
            ]);
        }
    }

    /** @param array<string, mixed> $report */
    private function report(array $report): void
    {
        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare('SELECT * FROM lobbies WHERE code = ? FOR UPDATE');
            $stmt->execute([(string) ($report['code'] ?? '')]);
            $lobby = $stmt->fetch();
            if ($lobby !== false && $lobby['status'] === 'playing' && $lobby['game'] === 'commander') {
                $game = new Commander();
                $this->runner->change($lobby, static fn (array $state): array => $state['key'] === $report['key'] ? $game->report($state, $report) : $state);
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            $this->pdo->rollBack();
            // Een lobby die net opgeruimd is, mag de andere potjes niet tegenhouden.
            if (!$e instanceof ApiException) {
                throw $e;
            }
        }
    }

    /** @return list<array<string, mixed>> de potjes die nu gespeeld worden, met wie er zit en wat die doet */
    private function games(): array
    {
        $found = $this->pdo->query(
            "SELECT l.id, l.code, g.state,
                    (SELECT TIMESTAMPDIFF(SECOND, MAX(s.last_seen_at), NOW(3)) FROM seats s WHERE s.lobby_id = l.id) AS idle
             FROM lobbies l JOIN game_states g ON g.lobby_id = l.id WHERE l.game = 'commander' AND l.status = 'playing' ORDER BY l.id"
        )->fetchAll();
        $games = [];
        foreach ($found as $row) {
            $state = json_decode((string) $row['state'], true, 512, JSON_THROW_ON_ERROR);
            if (!in_array($state['phase'], ['waiting', 'playing'], true)) {
                continue;
            }
            $stmt = $this->pdo->prepare('SELECT seat_no, kind, name, bot_level FROM seats WHERE lobby_id = ? ORDER BY seat_no');
            $stmt->execute([$row['id']]);
            $games[] = [
                'key' => $state['key'],
                'code' => $row['code'],
                'phase' => $state['phase'],
                'pool' => $state['pool'],
                // Zoveel seconden heeft geen van de spelers meer gekeken.
                'idle' => (int) ($row['idle'] ?? 0),
                'seats' => array_map(static fn (array $seat): array => [
                    'seat' => (int) $seat['seat_no'],
                    'name' => $seat['name'],
                    'human' => $seat['kind'] === 'human',
                    'level' => (int) ($seat['bot_level'] ?? 5),
                    'deck' => $state['decks'][(int) $seat['seat_no']] ?? 0,
                ], $stmt->fetchAll()),
                'queue' => $state['queue'],
            ];
        }

        return $games;
    }
}
