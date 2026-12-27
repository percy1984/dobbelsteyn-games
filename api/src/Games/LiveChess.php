<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;
use LogicException;

/**
 * Schaken zonder beurten: allebei tegelijk zetten, en stukken schuiven echt over het bord. De regels voor
 * bewegen, botsen en slaan staan in `LiveBoard`; hier staan de klok, de opdrachten en het einde. Zie
 * `docs/schaken-zonder-beurten.md`.
 *
 * Staat:
 *  - `players` plaatsnummers: eerst wit, dan zwart
 *  - `pieces`, `lastCapture`, `seq` van `LiveBoard`
 *  - `clock` de speltijd: `at` milliseconden, en `since` het moment waarop die weer ging lopen, of null als
 *    de klok stilstaat; `resumeAt` is wanneer hij weer gaat lopen, `waitFor` de plaats waarop gewacht wordt
 *  - `thinkAt` per botplaats wanneer die weer kijkt, in speltijd
 *  - `captured` geslagen stukken per kleur die ze kwijt is
 *  - `end` null, of de reden en de winnaar
 */
final class LiveChess implements RealTimeGame
{
    /** Horen we zo lang niets van een speler, dan staat de klok stil. */
    public const PAUSE_AFTER_MS = 4000;
    /** Aftellen aan het begin en na een pauze. */
    public const COUNTDOWN_MS = 3000;

    public function slug(): string
    {
        return 'schaken-zonder-beurten';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 2;
    }

    public function pollMs(array $state): int
    {
        // Op snel is een stuk in 0,4 seconde een veld verder.
        return $state['settings']['speed'] === 'fast' ? 250 : 500;
    }

    public function settingsSchema(): array
    {
        return [['key' => 'speed', 'type' => 'choice', 'default' => 'normal', 'choices' => array_keys(LiveBoard::SPEEDS)]];
    }

    public function normalizeSettings(array $settings): array
    {
        $speed = $settings['speed'] ?? 'normal';
        if (!is_string($speed) || !isset(LiveBoard::SPEEDS[$speed])) {
            throw new InvalidArgumentException('Ongeldige waarde voor speed.');
        }

        return ['speed' => $speed];
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        if (count($seatNos) !== 2) {
            throw new InvalidArgumentException('Schaken zonder beurten is voor twee spelers.');
        }
        $settings = $this->normalizeSettings($settings);
        $board = LiveBoard::initial(LiveBoard::SPEEDS[$settings['speed']]);

        return new GameStep([
            'settings' => $settings,
            'players' => $rng->int(0, 1) === 0 ? array_values($seatNos) : array_reverse(array_values($seatNos)),
            'pieces' => $board->pieces,
            'lastCapture' => 0,
            'seq' => 0,
            'clock' => ['at' => 0, 'since' => null, 'resumeAt' => $nowMs + self::COUNTDOWN_MS, 'waitFor' => null],
            'thinkAt' => [],
            'captured' => [[], []],
            'end' => null,
        ], []);
    }

    /** Iedereen mag altijd; er zijn geen beurten. */
    public function activeSeats(array $state): array
    {
        return $state['end'] === null ? $state['players'] : [];
    }

    public function isFreeMove(array $state, array $move): bool
    {
        return true;
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        throw new LogicException('Bots spelen hier in tick().');
    }

    /** @param array<string, mixed> $state */
    private function board(array $state): LiveBoard
    {
        return new LiveBoard($state['pieces'], $state['clock']['at'], $state['lastCapture'], $state['seq'], LiveBoard::SPEEDS[$state['settings']['speed']]);
    }

    /** @param array<string, mixed> $state */
    private function gameTime(array $state, int $nowMs): int
    {
        $clock = $state['clock'];

        return $clock['since'] === null ? $clock['at'] : $clock['at'] + max(0, $nowMs - $clock['since']);
    }

    /** @param array<int, int> $silentMs */
    private function missing(array $silentMs): ?int
    {
        foreach ($silentMs as $seat => $ms) {
            if ($ms > self::PAUSE_AFTER_MS) {
                return $seat;
            }
        }

        return null;
    }

    public function isDue(array $state, array $bots, array $silentMs, int $nowMs): bool
    {
        if ($state['end'] !== null) {
            return false;
        }
        $missing = $this->missing($silentMs);
        $clock = $state['clock'];
        if ($clock['since'] === null) {
            return $missing !== $clock['waitFor'] || ($clock['resumeAt'] !== null && $nowMs >= $clock['resumeAt']);
        }
        if ($missing !== null) {
            return true;
        }
        $time = $this->gameTime($state, $nowMs);
        $next = min($this->board($state)->nextEvent(), $state['lastCapture'] + LiveBoard::SPEEDS[$state['settings']['speed']]['quiet']);
        foreach (array_keys($bots) as $seat) {
            $next = min($next, $state['thinkAt'][$seat] ?? 0);
        }

        return $next <= $time;
    }

    public function tick(array $state, array $bots, array $silentMs, Rng $rng, int $nowMs): GameStep
    {
        if ($state['end'] !== null) {
            return new GameStep($state, []);
        }
        $missing = $this->missing($silentMs);
        if ($state['clock']['since'] === null) {
            return $this->tickPaused($state, $missing, $nowMs);
        }

        // Is er iemand weg, dan liep de klok maar door tot we dat hadden kunnen merken.
        $until = $missing === null ? $nowMs : max($state['clock']['since'], $nowMs - max($silentMs) + self::PAUSE_AFTER_MS);
        [$state, $events] = $this->run($state, $until);
        if ($state['end'] === null && $missing !== null) {
            $state['clock'] = ['at' => $state['clock']['at'], 'since' => null, 'resumeAt' => null, 'waitFor' => $missing];
        } elseif ($state['end'] === null) {
            foreach ($bots as $seat => $level) {
                if (($state['thinkAt'][$seat] ?? 0) <= $state['clock']['at']) {
                    $state = $this->letBotThink($state, $seat, $level, $rng);
                }
            }
        }

        return new GameStep($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function tickPaused(array $state, ?int $missing, int $nowMs): GameStep
    {
        $clock = $state['clock'];
        if ($missing !== null) {
            $clock = [...$clock, 'resumeAt' => null, 'waitFor' => $missing];
        } elseif ($clock['waitFor'] !== null) {
            $clock = [...$clock, 'resumeAt' => $nowMs + self::COUNTDOWN_MS, 'waitFor' => null];
        } elseif ($clock['resumeAt'] !== null && $nowMs >= $clock['resumeAt']) {
            $clock = [...$clock, 'since' => $clock['resumeAt'], 'resumeAt' => null];
        }

        return new GameStep([...$state, 'clock' => $clock], []);
    }

    /**
     * Laat de klok lopen tot dit moment en kijkt of het spel daarbij eindigt.
     *
     * @param array<string, mixed> $state
     * @return array{array<string, mixed>, list<array<string, mixed>>}
     */
    private function run(array $state, int $nowMs): array
    {
        $board = $this->board($state);
        $until = $this->gameTime($state, $nowMs);
        $end = null;
        while (true) {
            $quietEnd = $board->lastCapture + $board->speed['quiet'];
            $next = min($board->nextEvent(), $quietEnd);
            if ($next > $until) {
                $board->advance($until);
                break;
            }
            if ($board->nextEvent() <= $quietEnd) {
                if ($board->advance($next)) {
                    $kings = array_values(array_filter($board->pieces, static fn (array $piece): bool => $piece['kind'] === 'k'));
                    $end = $kings === [] ? ['reason' => 'bothKings', 'winner' => null] : ['reason' => 'king', 'winner' => $state['players'][$kings[0]['color']]];
                    break;
                }
                if (count($board->pieces) === 2) {
                    $end = ['reason' => 'onlyKings', 'winner' => null];
                    break;
                }
            } else {
                $board->advance($quietEnd);
                $end = ['reason' => 'quiet', 'winner' => null];
                break;
            }
        }

        $events = [];
        foreach ($board->log as $event) {
            if ($event['type'] === 'captured') {
                $state['captured'][$event['color']][] = $event['kind'];
                $events[] = ['type' => 'captured', 'seat' => $state['players'][$event['byColor']], 'piece' => $event['byKind'], 'captured' => $event['kind'], 'own' => $event['color'] === $event['byColor'], 'square' => $event['square']];
            } elseif ($event['type'] === 'promoted') {
                $events[] = ['type' => 'promoted', 'seat' => $state['players'][$event['color']], 'square' => $event['square']];
            }
        }
        $state = $this->save($state, $board);
        $state['clock'] = [...$state['clock'], 'at' => $board->time, 'since' => $nowMs];
        if ($end !== null) {
            [$state, $last] = $this->end($state, $end['reason'], $end['winner']);
            $events[] = $last;
        }

        return [$state, $events];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function save(array $state, LiveBoard $board): array
    {
        return [...$state, 'pieces' => $board->pieces, 'lastCapture' => $board->lastCapture, 'seq' => $board->seq];
    }

    /**
     * @param array<string, mixed> $state
     * @return array{array<string, mixed>, array<string, mixed>}
     */
    private function end(array $state, string $reason, ?int $winner): array
    {
        $state['end'] = ['reason' => $reason, 'winner' => $winner];
        $state['clock'] = ['at' => $state['clock']['at'], 'since' => null, 'resumeAt' => null, 'waitFor' => null];

        return [$state, ['type' => 'ended', ...$state['end']]];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function letBotThink(array $state, int $seat, int $level, Rng $rng): array
    {
        $board = $this->board($state);
        $bot = new LiveChessBot($level);
        if (isset($state['thinkAt'][$seat])) {
            $bot->play($board, (int) array_search($seat, $state['players'], true), $rng);
        }
        $state = $this->save($state, $board);
        $state['thinkAt'][$seat] = $board->time + $bot->pause($board->speed, $rng);

        return $state;
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        return $this->applyStep($state, $seatNo, $move, $rng, $state['clock']['since'] ?? 0)->state;
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        $player = array_search($seatNo, $state['players'], true);
        if ($player === false || $state['end'] !== null) {
            throw new InvalidMove('Je kunt nu niets doen.');
        }
        $type = $move['type'] ?? null;
        if ($type === 'resign') {
            // Misschien is de koning net gevallen; dan is het spel al beslist.
            [$state, $events] = $state['clock']['since'] === null ? [$state, []] : $this->run($state, $nowMs);
            if ($state['end'] === null) {
                [$state, $events[]] = $this->end($state, 'resigned', $state['players'][1 - $player]);
            }

            return new GameStep($state, $events);
        }
        if ($type !== 'order') {
            throw new InvalidMove('Onbekende zet.');
        }
        if ($state['clock']['resumeAt'] !== null && $nowMs >= $state['clock']['resumeAt']) {
            $state['clock'] = [...$state['clock'], 'since' => $state['clock']['resumeAt'], 'resumeAt' => null];
        }
        if ($state['clock']['since'] === null) {
            throw new InvalidMove('De klok staat stil.');
        }

        // Eerst alles wat al gebeurd is; daarna kan het spel afgelopen zijn of het stuk geslagen.
        [$state, $events] = $this->run($state, $nowMs);
        if ($state['end'] !== null) {
            return new GameStep($state, $events);
        }
        [$id, $to] = [$move['piece'] ?? null, $move['to'] ?? null];
        if (!is_int($id) || ($state['pieces'][$id]['color'] ?? null) !== $player) {
            throw new InvalidMove('Dat stuk is er niet meer.');
        }
        if (!is_string($to) || preg_match('/^[a-h][1-8]$/D', $to) !== 1) {
            throw new InvalidMove('Dat stuk kan daar niet heen.');
        }
        $board = $this->board($state);
        if (!$board->isReady($board->pieces[$id])) {
            throw new InvalidMove('Dat stuk is nog niet klaar.');
        }
        if (!$board->order($id, LiveBoard::square($to))) {
            throw new InvalidMove('Dat stuk kan daar niet heen.');
        }

        return new GameStep($this->save($state, $board), $events);
    }

    public function outcome(array $state): ?array
    {
        if ($state['end'] === null) {
            return null;
        }

        return ['winners' => $state['end']['winner'] === null ? [] : [$state['end']['winner']]];
    }

    public function view(array $state, int $seatNo): array
    {
        return $this->viewAt($state, $seatNo, $state['clock']['since'] ?? 0);
    }

    public function viewAt(array $state, int $seatNo, int $nowMs): array
    {
        $board = $this->board($state);
        $clock = $state['clock'];

        return [
            'settings' => $state['settings'],
            'speed' => $board->speed,
            'white' => $state['players'][0],
            'black' => $state['players'][1],
            'clock' => [
                'time' => $this->gameTime($state, $nowMs),
                'running' => $clock['since'] !== null,
                'resumeIn' => $clock['resumeAt'] === null ? null : max(0, $clock['resumeAt'] - $nowMs),
                'waitFor' => $clock['waitFor'],
            ],
            'pieces' => $board->tracks(),
            'captured' => $state['captured'],
            'drawAt' => $state['lastCapture'] + $board->speed['quiet'],
            'end' => $state['end'],
        ];
    }
}
