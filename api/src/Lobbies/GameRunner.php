<?php

declare(strict_types=1);

namespace Dg\Lobbies;

use Closure;
use Dg\ApiException;
use Dg\Games\EventedGame;
use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\GameRegistry;
use Dg\Games\InvalidMove;
use Dg\Games\RealTimeGame;
use Dg\Games\Rng;
use Dg\Games\SecretGame;
use PDO;

/**
 * Draait het spel zelf: beginstaat maken, zetten valideren en uitvoeren, bots laten spelen en het
 * einde vaststellen. De volledige staat blijft op de server; spelers krijgen alleen hun eigen `view`.
 * Wordt aangeroepen binnen een transactie waarin de lobby al vergrendeld is.
 */
final class GameRunner
{
    /**
     * Veiligheidsgrens: een bot-reeks stopt hier, zodat een fout in een game nooit eindeloos loopt. Ruim
     * boven een heel spel, want bots spelen in een keer uit als alle mensen eruit liggen (Blufpoker met
     * acht spelers haalt ruim 1100 zetten). Stopt een reeks te vroeg, dan staat het spel stil.
     */
    private const MAX_BOT_MOVES = 5000;

    /** Zoveel gebeurtenissen gaan er hooguit mee in de lobbyview; oudere heeft de client niet meer nodig. */
    private const EVENTS_IN_VIEW = 100;

    /** Zoveel gebeurtenissen bewaren we per lobby; oudere worden opgeruimd. */
    private const EVENTS_KEPT = 500;

    /** @var Closure(): int servertijd in milliseconden */
    private readonly Closure $clock;

    public function __construct(
        private readonly PDO $pdo,
        private readonly GameRegistry $games,
        private readonly Rng $rng,
        ?Closure $clock = null,
    ) {
        $this->clock = $clock ?? static fn (): int => (int) floor(microtime(true) * 1000);
    }

    /**
     * Start het spel: maakt de beginstaat, zet de lobby op `playing` en laat bots die als eerste
     * aan de beurt zijn meteen spelen.
     *
     * @param array<string, mixed> $lobby
     * @param list<array<string, mixed>> $seats
     */
    public function begin(array $lobby, array $seats): void
    {
        $game = $this->games->get($lobby['game']);
        $seatNos = array_map(static fn (array $seat): int => (int) $seat['seat_no'], $seats);
        sort($seatNos);

        $settings = json_decode((string) $lobby['settings'], true, 512, JSON_THROW_ON_ERROR);
        $step = $this->startStep($game, $seatNos, $game->normalizeSettings($settings));
        $state = $step->state;

        // Een nieuwe wedstrijd begint met een lege zetlog.
        $this->clear((int) $lobby['id']);
        $this->pdo->prepare('INSERT INTO game_states (lobby_id, state, turn_no) VALUES (?, ?, 0)')
            ->execute([$lobby['id'], json_encode($state, JSON_THROW_ON_ERROR)]);
        $this->pdo->prepare("UPDATE lobbies SET status = 'playing', countdown_ends_at = NULL WHERE id = ?")
            ->execute([$lobby['id']]);

        $this->continueAfterChange($lobby, $seats, $game, $state, 0, $step->events);
    }

    /**
     * Wist de spelstaat en de zetlog van een lobby. Kijkt eerst of er iets te wissen is: een DELETE die
     * niets vindt, laat MySQL een heel bereik vergrendelen, en dan zitten lobby's die tegelijk een spel
     * beginnen elkaar in de weg.
     */
    public function clear(int $lobbyId): void
    {
        foreach (['game_states', 'game_events'] as $table) {
            $exists = $this->pdo->prepare("SELECT 1 FROM $table WHERE lobby_id = ? LIMIT 1");
            $exists->execute([$lobbyId]);
            if ($exists->fetchColumn() !== false) {
                $this->pdo->prepare("DELETE FROM $table WHERE lobby_id = ?")->execute([$lobbyId]);
            }
        }
    }

    /**
     * Laat bots doorspelen zonder zelf een zet te doen. Nodig als een weggevallen speler door een bot
     * vervangen is die nu aan de beurt is.
     *
     * @param array<string, mixed> $lobby
     * @param list<array<string, mixed>> $seats
     */
    public function resume(array $lobby, array $seats): void
    {
        if ($lobby['status'] !== 'playing') {
            return;
        }

        $game = $this->games->get($lobby['game']);
        [$state, $turnNo] = $this->loadState((int) $lobby['id']);

        $this->continueAfterChange($lobby, $seats, $game, $state, $turnNo);
    }

    /**
     * Voert de zet van een speler uit (na validatie door de game) en laat daarna de bots spelen.
     *
     * @param array<string, mixed> $lobby
     * @param list<array<string, mixed>> $seats
     * @param array<string, mixed> $move
     */
    public function move(array $lobby, array $seats, int $seatNo, array $move): void
    {
        if ($lobby['status'] !== 'playing') {
            throw new ApiException(409, 'Er is geen spel bezig.', 'not_playing');
        }

        $game = $this->games->get($lobby['game']);
        [$state, $turnNo] = $this->loadState((int) $lobby['id']);
        $events = [];
        // Bij een spel met geheimen alleen naspelen als een poll dat nu ook zou doen: zo verschuift een zet
        // het ritme niet en valt hij niet op.
        $quiet = $game instanceof SecretGame && $game->isSecret($state) && !$this->isDue($lobby, $seats);
        if ($game instanceof RealTimeGame && !$quiet) {
            // Eerst naspelen: de klok kan stilstaan omdat er iemand weg is, of het spel kan al beslist zijn.
            $step = $game->tick($state, $this->bots($seats), $this->silentMs($seats), $this->rng, ($this->clock)());
            [$state, $events] = [$step->state, $step->events];
        }

        // Een vrije zet (alleen bij EventedGame) hoeft niet aan de beurt te zijn; de game valideert zelf.
        $free = $game instanceof EventedGame && $game->isFreeMove($state, $move);
        if (!$free && !in_array($seatNo, $game->activeSeats($state), true)) {
            throw new ApiException(409, 'Je bent nu niet aan de beurt.', 'not_your_turn');
        }

        try {
            $step = $this->applyStep($game, $state, $seatNo, $move);
        } catch (InvalidMove $e) {
            throw new ApiException(422, $e->getMessage(), 'invalid_move');
        }

        if ($quiet) {
            // Een zet in het geheim: alleen wie hem doet, krijgt meteen de nieuwe stand (als antwoord).
            $this->saveQuietly((int) $lobby['id'], $step->state);

            return;
        }

        $this->continueAfterChange($lobby, $seats, $game, $step->state, $turnNo + 1, [...$events, ...$step->events]);
    }

    /**
     * Past de staat van een lopend spel aan buiten een zet om (de spelcomputer van Commander). De lobby is
     * vergrendeld door de aanroeper. Verandert er niets, dan hoeft niemand een nieuwe stand op te halen.
     *
     * @param array<string, mixed> $lobby
     * @param callable(array<string, mixed>): array<string, mixed> $change
     */
    public function change(array $lobby, callable $change): void
    {
        [$state, $turnNo] = $this->loadState((int) $lobby['id']);
        $new = $change($state);
        if ($new !== $state) {
            $this->continueAfterChange($lobby, [], $this->games->get($lobby['game']), $new, $turnNo + 1);
        }
    }

    public function isRealTime(string $slug): bool
    {
        return $this->games->get($slug) instanceof RealTimeGame;
    }

    /**
     * Is er in een spel zonder beurten iets na te spelen? Altijd false bij andere games. Kijkt zonder de
     * lobby te vergrendelen, zodat gewone polls elkaar niet ophouden.
     *
     * @param array<string, mixed> $lobby
     * @param list<array<string, mixed>> $seats
     */
    public function isDue(array $lobby, array $seats): bool
    {
        $game = $this->games->get($lobby['game']);
        if ($lobby['status'] !== 'playing' || !$game instanceof RealTimeGame) {
            return false;
        }
        [$state] = $this->loadState((int) $lobby['id']);

        return $game->isDue($state, $this->bots($seats), $this->silentMs($seats), ($this->clock)());
    }

    /**
     * Speelt in een spel zonder beurten na wat er tot nu gebeurd is.
     *
     * @param array<string, mixed> $lobby
     * @param list<array<string, mixed>> $seats
     */
    public function tick(array $lobby, array $seats): void
    {
        // Een andere poll kan ons net voor geweest zijn.
        if (!$this->isDue($lobby, $seats)) {
            return;
        }
        /** @var RealTimeGame $game */
        $game = $this->games->get($lobby['game']);
        [$state, $turnNo] = $this->loadState((int) $lobby['id']);
        $now = ($this->clock)();
        $step = $game->tick($state, $this->bots($seats), $this->silentMs($seats), $this->rng, $now);
        $seat = (int) $seats[0]['seat_no'];
        // Een spel met geheimen meldt altijd iets nieuws, anders verraadt juist de stilte dat er niets gebeurt.
        if (!$game instanceof SecretGame && $step->events === [] && $game->viewAt($step->state, $seat, $now) == $game->viewAt($state, $seat, $now)) {
            // Er is niets te zien (een bot keek en deed niets): dan hoeft niemand een nieuwe stand op te halen.
            $this->saveQuietly((int) $lobby['id'], $step->state);

            return;
        }

        $this->continueAfterChange($lobby, $seats, $game, $step->state, $turnNo + 1, $step->events);
    }

    /** Bewaart de staat zonder dat iemand een nieuwe stand hoeft op te halen. @param array<string, mixed> $state */
    private function saveQuietly(int $lobbyId, array $state): void
    {
        $this->pdo->prepare('UPDATE game_states SET state = ? WHERE lobby_id = ?')
            ->execute([json_encode($state, JSON_THROW_ON_ERROR), $lobbyId]);
    }

    /**
     * @param list<array<string, mixed>> $seats
     * @return array<int, int> plaats naar niveau
     */
    private function bots(array $seats): array
    {
        $bots = [];
        foreach ($seats as $seat) {
            if ($seat['kind'] === 'bot') {
                $bots[(int) $seat['seat_no']] = (int) $seat['bot_level'];
            }
        }

        return $bots;
    }

    /**
     * @param list<array<string, mixed>> $seats
     * @return array<int, int> per mens hoe lang we niets hoorden
     */
    private function silentMs(array $seats): array
    {
        $silent = [];
        foreach ($seats as $seat) {
            if ($seat['kind'] === 'human') {
                $silent[(int) $seat['seat_no']] = max(0, (int) $seat['silent_ms']);
            }
        }

        return $silent;
    }

    /**
     * Wat een speler van het lopende of afgelopen spel mag zien.
     *
     * @param array<string, mixed> $lobby
     * @return array{gameView: array<string, mixed>, activeSeats: list<int>, result: array{winners: list<int>}|null, turnNo: int, events: list<array<string, mixed>>, pollMs?: int}|null
     */
    public function viewFor(array $lobby, int $seatNo): ?array
    {
        if (!in_array($lobby['status'], ['playing', 'finished'], true)) {
            return null;
        }

        $game = $this->games->get($lobby['game']);
        [$state, $turnNo] = $this->loadState((int) $lobby['id']);

        return [
            'gameView' => $game instanceof RealTimeGame ? $game->viewAt($state, $seatNo, ($this->clock)()) : $game->view($state, $seatNo),
            'activeSeats' => $game->activeSeats($state),
            'result' => $game->outcome($state),
            'turnNo' => $turnNo,
            // De zetlog: publieke gebeurtenissen met volgnummer seq, oplopend. Leeg bij games zonder zetlog.
            'events' => $this->recentEvents((int) $lobby['id']),
        ] + ($game instanceof RealTimeGame && $lobby['status'] === 'playing' ? ['pollMs' => $game->pollMs($state)] : []);
    }

    /**
     * Slaat de nieuwe staat op, laat bots spelen en stelt vast of het spel afgelopen is.
     *
     * @param array<string, mixed> $lobby
     * @param list<array<string, mixed>> $seats
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events gebeurtenissen die bij deze wijziging horen
     */
    private function continueAfterChange(array $lobby, array $seats, Game $game, array $state, int $turnNo, array $events = []): void
    {
        // In een spel zonder beurten spelen bots in `tick()`.
        $bots = $game instanceof RealTimeGame ? [] : $this->bots($seats);

        for ($i = 0; $i < self::MAX_BOT_MOVES && $game->outcome($state) === null; $i++) {
            $botSeats = array_values(array_filter($game->activeSeats($state), static fn (int $seatNo): bool => isset($bots[$seatNo])));
            if ($botSeats === []) {
                break;
            }
            foreach ($botSeats as $seatNo) {
                if ($game->outcome($state) !== null) {
                    break;
                }
                $step = $this->applyStep($game, $state, $seatNo, $game->botMove($state, $seatNo, $bots[$seatNo], $this->rng));
                $state = $step->state;
                array_push($events, ...$step->events);
                $turnNo++;
            }
        }

        $this->pdo->prepare('UPDATE game_states SET state = ?, turn_no = ? WHERE lobby_id = ?')
            ->execute([json_encode($state, JSON_THROW_ON_ERROR), $turnNo, $lobby['id']]);
        $this->recordEvents((int) $lobby['id'], $events);

        $finished = $game->outcome($state) !== null;
        $this->pdo->prepare(
            "UPDATE lobbies SET status = ?, version = version + 1, last_activity_at = NOW(3) WHERE id = ?"
        )->execute([$finished ? 'finished' : 'playing', $lobby['id']]);
    }

    /**
     * @param list<int> $seatNos
     * @param array<string, mixed> $settings
     */
    private function startStep(Game $game, array $seatNos, array $settings): GameStep
    {
        if ($game instanceof EventedGame) {
            return $game->startStep($seatNos, $settings, $this->rng, ($this->clock)());
        }

        return new GameStep($game->start($seatNos, $settings, $this->rng));
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private function applyStep(Game $game, array $state, int $seatNo, array $move): GameStep
    {
        if ($game instanceof EventedGame) {
            return $game->applyStep($state, $seatNo, $move, $this->rng, ($this->clock)());
        }

        return new GameStep($game->apply($state, $seatNo, $move, $this->rng));
    }

    /**
     * Voegt gebeurtenissen toe aan de zetlog met oplopende volgnummers en ruimt oude op. De lobby is
     * vergrendeld (zie de klasse), dus MAX(seq) + 1 is veilig.
     *
     * @param list<array<string, mixed>> $events
     */
    private function recordEvents(int $lobbyId, array $events): void
    {
        if ($events === []) {
            return;
        }

        $stmt = $this->pdo->prepare('SELECT COALESCE(MAX(seq), 0) FROM game_events WHERE lobby_id = ?');
        $stmt->execute([$lobbyId]);
        $seq = (int) $stmt->fetchColumn();

        $insert = $this->pdo->prepare('INSERT INTO game_events (lobby_id, seq, event) VALUES (?, ?, ?)');
        // Wat meteen weer opgeruimd zou worden, slaan we niet eerst op.
        $kept = array_slice($events, -self::EVENTS_KEPT);
        $seq += count($events) - count($kept);
        foreach ($kept as $event) {
            $insert->execute([$lobbyId, ++$seq, json_encode($event, JSON_THROW_ON_ERROR)]);
        }

        $this->pdo->prepare('DELETE FROM game_events WHERE lobby_id = ? AND seq <= ?')
            ->execute([$lobbyId, $seq - self::EVENTS_KEPT]);
    }

    /** @return list<array<string, mixed>> de laatste gebeurtenissen, oplopend, elk met `seq` en het tijdstip `time` (ms) */
    private function recentEvents(int $lobbyId): array
    {
        $stmt = $this->pdo->prepare('SELECT seq, event, ROUND(UNIX_TIMESTAMP(created_at) * 1000) AS time FROM game_events WHERE lobby_id = ? ORDER BY seq DESC LIMIT ' . self::EVENTS_IN_VIEW);
        $stmt->execute([$lobbyId]);

        $events = [];
        foreach (array_reverse($stmt->fetchAll()) as $row) {
            $event = json_decode((string) $row['event'], true, 512, JSON_THROW_ON_ERROR);
            $events[] = ['seq' => (int) $row['seq'], 'time' => (int) $row['time']] + $event;
        }

        return $events;
    }

    /** @return array{0: array<string, mixed>, 1: int} */
    private function loadState(int $lobbyId): array
    {
        $stmt = $this->pdo->prepare('SELECT state, turn_no FROM game_states WHERE lobby_id = ?');
        $stmt->execute([$lobbyId]);
        $row = $stmt->fetch();
        if ($row === false) {
            throw new ApiException(409, 'Er is geen spel bezig.', 'not_playing');
        }

        return [json_decode((string) $row['state'], true, 512, JSON_THROW_ON_ERROR), (int) $row['turn_no']];
    }
}
