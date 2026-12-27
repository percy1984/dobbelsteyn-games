<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * Het bord van Schaken zonder beurten: stukken met een opdracht, en wat er gebeurt als de tijd loopt.
 *
 * Een stuk dat schuift staat op het veld waar het midden van het stuk het dichtst bij is: halverwege
 * gaat het over naar het volgende veld, en dan wordt gekeken wat daar staat. Een paard in de lucht staat
 * nergens. De regels staan in `docs/schaken-zonder-beurten.md`.
 *
 * Een stuk is `[color, kind, square, moved, readyFrom, readyAt, order]`; velden zijn 0 (a1) tot en met 63 (h8).
 * Een opdracht is `[path, start, seq, entered]`: de velden na het vertrek, het tijdstip en de hoeveelste
 * opdracht het is, en hoeveel velden van het pad het stuk al bereikt heeft.
 *
 * @phpstan-type Order array{path: list<int>, start: int, seq: int, entered: int}
 * @phpstan-type Piece array{color: int, kind: string, square: int, moved: bool, readyFrom: int, readyAt: int, order: Order|null}
 */
final class LiveBoard
{
    public const NEVER = PHP_INT_MAX;

    /** Snelheden: tijd per veld, voor een paardensprong en de wachttijd, en wanneer het zonder slag remise is. */
    public const SPEEDS = [
        'slow' => ['step' => 3000, 'jump' => 6000, 'rest' => 10_000, 'quiet' => 300_000],
        'normal' => ['step' => 1000, 'jump' => 2000, 'rest' => 3000, 'quiet' => 120_000],
        'fast' => ['step' => 400, 'jump' => 1000, 'rest' => 1000, 'quiet' => 120_000],
    ];

    private const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    private const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    private const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

    /** @var list<array<string, mixed>> wat er gebeurde tijdens `advance()`, oudste eerst */
    public array $log = [];

    /**
     * @param array<int, Piece> $pieces per nummer van het stuk
     * @param array{step: int, jump: int, rest: int, quiet: int} $speed
     */
    public function __construct(
        public array $pieces,
        public int $time,
        public int $lastCapture,
        public int $seq,
        public readonly array $speed,
    ) {
    }

    /** @param array{step: int, jump: int, rest: int, quiet: int} $speed */
    public static function initial(array $speed): self
    {
        $pieces = [];
        foreach ([0, 1] as $color) {
            foreach (str_split('rnbqkbnr') as $x => $kind) {
                $pieces[] = self::piece($color, $kind, $color === 0 ? $x : 56 + $x);
            }
            for ($x = 0; $x < 8; $x++) {
                $pieces[] = self::piece($color, 'p', $color === 0 ? 8 + $x : 48 + $x);
            }
        }

        return new self($pieces, 0, 0, 0, $speed);
    }

    /** @return Piece */
    public static function piece(int $color, string $kind, int $square): array
    {
        return ['color' => $color, 'kind' => $kind, 'square' => $square, 'moved' => false, 'readyFrom' => 0, 'readyAt' => 0, 'order' => null];
    }

    public static function name(int $square): string
    {
        return 'abcdefgh'[$square & 7] . (($square >> 3) + 1);
    }

    public static function square(string $name): int
    {
        return ((int) $name[1] - 1) * 8 + ord($name[0]) - 97;
    }

    /**
     * Het veld waar een stuk nu op staat, of null voor een paard in de lucht.
     *
     * @param Piece $piece
     */
    public static function on(array $piece): ?int
    {
        if ($piece['order'] === null) {
            return $piece['square'];
        }
        if ($piece['kind'] === 'n') {
            return null;
        }

        return $piece['order']['entered'] === 0 ? $piece['square'] : $piece['order']['path'][$piece['order']['entered'] - 1];
    }

    /** @param Piece $piece */
    public function isReady(array $piece): bool
    {
        return $piece['order'] === null && $piece['readyAt'] <= $this->time;
    }

    /**
     * Waar een stuk naartoe mag, met het pad erheen. Alleen hoe het stuk beweegt telt: door andere
     * stukken heen mag.
     *
     * @return array<int, list<int>> bestemming naar pad
     */
    public function targets(int $id): array
    {
        $piece = $this->pieces[$id];
        $from = $piece['square'];
        [$x, $y] = [$from & 7, $from >> 3];
        $targets = [];
        $slide = static function (array $directions, int $max) use ($x, $y, &$targets): void {
            foreach ($directions as [$dx, $dy]) {
                $path = [];
                for ($i = 1; $i <= $max; $i++) {
                    [$tx, $ty] = [$x + $i * $dx, $y + $i * $dy];
                    if ($tx < 0 || $tx > 7 || $ty < 0 || $ty > 7) {
                        break;
                    }
                    $path[] = $ty * 8 + $tx;
                    $targets[$ty * 8 + $tx] = $path;
                }
            }
        };

        switch ($piece['kind']) {
            case 'n':
                $slide(self::JUMPS, 1);
                break;
            case 'b':
                $slide(self::DIAGONAL, 7);
                break;
            case 'r':
                $slide(self::STRAIGHT, 7);
                break;
            case 'q':
                $slide([...self::STRAIGHT, ...self::DIAGONAL], 7);
                break;
            case 'k':
                $slide([...self::STRAIGHT, ...self::DIAGONAL], 1);
                foreach ([-1, 1] as $side) {
                    if ($this->castlingRook($id, $side) !== null) {
                        $targets[$from + 2 * $side] = [$from + $side, $from + 2 * $side];
                    }
                }
                break;
            case 'p':
                $forward = $piece['color'] === 0 ? 1 : -1;
                $slide([[0, $forward]], $piece['moved'] ? 1 : 2);
                $diagonal = [];
                foreach ([-1, 1] as $dx) {
                    $square = $from + 8 * $forward + $dx;
                    if ($x + $dx >= 0 && $x + $dx <= 7 && $square >= 0 && $square < 64 && $this->enemyOn($square, $piece['color'])) {
                        $diagonal[$square] = [$square];
                    }
                }
                $targets += $diagonal;
        }

        return $targets;
    }

    private function enemyOn(int $square, int $color): bool
    {
        foreach ($this->pieces as $piece) {
            if ($piece['color'] !== $color && self::on($piece) === $square) {
                return true;
            }
        }

        return false;
    }

    /** De toren waarmee deze koning nu naar deze kant kan rokeren (-1 is de lange kant), of null. */
    private function castlingRook(int $king, int $side): ?int
    {
        $piece = $this->pieces[$king];
        if ($piece['moved'] || !$this->isReady($piece)) {
            return null;
        }
        $corner = $piece['square'] + ($side === 1 ? 3 : -4);
        $rook = null;
        foreach ($this->pieces as $id => $other) {
            $on = self::on($other);
            if ($on === $corner && $other['kind'] === 'r' && $other['color'] === $piece['color'] && !$other['moved'] && $this->isReady($other)) {
                $rook = $id;
            } elseif ($on !== null && $on > min($piece['square'], $corner) && $on < max($piece['square'], $corner)) {
                return null;
            }
        }

        return $rook;
    }

    /** Geeft een stuk opdracht om te gaan. Geeft false terug als dat stuk daar niet heen kan. */
    public function order(int $id, int $to): bool
    {
        if (!isset($this->pieces[$id]) || !$this->isReady($this->pieces[$id])) {
            return false;
        }
        $path = $this->targets($id)[$to] ?? null;
        if ($path === null) {
            return false;
        }
        $from = $this->pieces[$id]['square'];
        if ($this->pieces[$id]['kind'] === 'k' && count($path) === 2) {
            $side = $to > $from ? 1 : -1;
            $rook = (int) $this->castlingRook($id, $side);
            $this->depart($id, $path);
            $this->depart($rook, $side === 1 ? [$from + 2, $from + 1] : [$from - 3, $from - 2, $from - 1]);
        } else {
            $this->depart($id, $path);
        }

        return true;
    }

    /** @param list<int> $path */
    private function depart(int $id, array $path): void
    {
        $this->pieces[$id]['order'] = ['path' => $path, 'start' => $this->time, 'seq' => ++$this->seq, 'entered' => 0];
        $this->pieces[$id]['moved'] = true;
    }

    /**
     * Wanneer er met dit stuk weer iets gebeurt: een nieuw veld bereiken of aankomen.
     *
     * @param Piece $piece
     */
    private function nextTime(array $piece): int
    {
        $order = $piece['order'];
        if ($order === null) {
            return self::NEVER;
        }
        if ($piece['kind'] === 'n') {
            return $order['start'] + $this->speed['jump'];
        }
        $steps = count($order['path']);

        return $order['start'] + ($order['entered'] === $steps ? $steps * $this->speed['step'] : $order['entered'] * $this->speed['step'] + intdiv($this->speed['step'], 2));
    }

    /** Het eerstvolgende moment waarop er iets gebeurt; `NEVER` als alles stilstaat. */
    public function nextEvent(): int
    {
        $next = self::NEVER;
        foreach ($this->pieces as $piece) {
            $next = min($next, $this->nextTime($piece));
        }

        return $next;
    }

    /**
     * Laat de tijd lopen tot `$until`, of tot een koning geslagen is. Geeft true als dat laatste gebeurde.
     */
    public function advance(int $until): bool
    {
        while (($next = $this->nextEvent()) <= $until && $next !== self::NEVER) {
            $this->time = $next;
            // Alles wat op dit moment gebeurt, in de volgorde waarin de stukken vertrokken.
            $due = [];
            foreach ($this->pieces as $id => $piece) {
                if ($this->nextTime($piece) === $next) {
                    $due[$piece['order']['seq']] = $id;
                }
            }
            ksort($due);
            foreach ($due as $id) {
                if (isset($this->pieces[$id]) && $this->nextTime($this->pieces[$id]) === $next) {
                    $this->step($id);
                }
            }
            if ($this->kings() < 2) {
                return true;
            }
        }
        $this->time = $until === self::NEVER ? $this->time : max($this->time, $until);

        return false;
    }

    public function kings(): int
    {
        return count(array_filter($this->pieces, static fn (array $piece): bool => $piece['kind'] === 'k'));
    }

    private function step(int $id): void
    {
        $piece = $this->pieces[$id];
        $order = $piece['order'];
        if ($piece['kind'] === 'n') {
            $this->land($id, $order['path'][0]);

            return;
        }
        if ($order['entered'] === count($order['path'])) {
            $this->settle($id, $order['path'][$order['entered'] - 1]);

            return;
        }

        $target = $order['path'][$order['entered']];
        $last = $order['entered'] + 1 === count($order['path']);
        foreach ($this->pieces as $otherId => $other) {
            if ($otherId === $id || self::on($other) !== $target) {
                continue;
            }
            if ($other['color'] === $piece['color']) {
                $stays = $other['order'] === null || ($last && $order['path'][$order['entered']] === $other['order']['path'][count($other['order']['path']) - 1]);
                if ($stays) {
                    $this->settle($id, (int) self::on($piece), stopped: $target);

                    return;
                }
            } elseif ($other['order'] === null) {
                if ($piece['kind'] === 'p' && ($target & 7) === ($piece['square'] & 7)) {
                    // Een pion slaat alleen schuin.
                    $this->settle($id, (int) self::on($piece), stopped: $target);

                    return;
                }
                $this->capture($otherId, $id);
                // Na de slag stopt het stuk op dit veld.
                $this->pieces[$id]['order']['path'] = array_slice($order['path'], 0, $order['entered'] + 1);
            } elseif ($other['order']['seq'] < $order['seq']) {
                // Botsen er twee onderweg, dan slaat wie het eerst vertrok.
                $this->capture($id, $otherId);

                return;
            } else {
                $this->capture($otherId, $id);
            }
        }
        $this->pieces[$id]['order']['entered']++;
    }

    /** Een paard slaat alles op het veld waar het landt, ook een eigen stuk. */
    private function land(int $id, int $target): void
    {
        foreach ($this->pieces as $otherId => $other) {
            if ($otherId !== $id && self::on($other) === $target) {
                $this->capture($otherId, $id);
            }
        }
        $this->settle($id, $target);
    }

    private function capture(int $victim, int $by): void
    {
        $this->log[] = [
            'type' => 'captured', 'at' => $this->time, 'piece' => $victim, 'kind' => $this->pieces[$victim]['kind'], 'color' => $this->pieces[$victim]['color'],
            'by' => $by, 'byKind' => $this->pieces[$by]['kind'], 'byColor' => $this->pieces[$by]['color'],
            'square' => self::name(self::on($this->pieces[$victim]) ?? $this->pieces[$victim]['square']),
        ];
        unset($this->pieces[$victim]);
        $this->lastCapture = $this->time;
    }

    /** Een stuk komt tot stilstand en gaat in zijn wachttijd. `$stopped` is het veld dat bezet bleek. */
    private function settle(int $id, int $square, ?int $stopped = null): void
    {
        $square = $this->freeSquare($id, $square);
        $piece = &$this->pieces[$id];
        $this->log[] = ['type' => 'settled', 'at' => $this->time, 'piece' => $id, 'square' => $square, 'stopped' => $stopped];
        $piece['square'] = $square;
        $piece['order'] = null;
        $piece['readyFrom'] = $this->time;
        $piece['readyAt'] = $this->time + $this->speed['rest'];
        if ($piece['kind'] === 'p' && $square >> 3 === ($piece['color'] === 0 ? 7 : 0)) {
            $piece['kind'] = 'q';
            $this->log[] = ['type' => 'promoted', 'at' => $this->time, 'piece' => $id, 'color' => $piece['color'], 'square' => self::name($square)];
        }
    }

    /**
     * Het veld waar een stuk kan stoppen. Dat is bijna altijd het gevraagde veld. Staat daar net een ander
     * stuk stil (dat er vlak achteraan kwam), dan wordt het het dichtstbijzijnde lege veld.
     */
    private function freeSquare(int $id, int $square): int
    {
        $taken = [];
        foreach ($this->pieces as $otherId => $other) {
            $on = self::on($other);
            if ($otherId !== $id && $on !== null) {
                $taken[$on] = ($taken[$on] ?? false) || $other['order'] === null;
            }
        }
        if (!($taken[$square] ?? false)) {
            return $square;
        }
        $best = $square;
        $distance = self::NEVER;
        for ($i = 0; $i < 64; $i++) {
            $away = (($i & 7) - ($square & 7)) ** 2 + (($i >> 3) - ($square >> 3)) ** 2;
            if (!isset($taken[$i]) && $away < $distance) {
                [$best, $distance] = [$i, $away];
            }
        }

        return $best;
    }

    /**
     * De baan van elk stuk zoals die loopt als niemand meer iets doet, voor het scherm: `frames` zijn
     * momenten met een plek (kolom en rij), `goneAt` is wanneer het geslagen wordt.
     *
     * @return list<array<string, mixed>>
     */
    public function tracks(): array
    {
        $future = clone $this;
        $future->log = [];
        $future->advance(self::NEVER);

        $tracks = [];
        foreach ($this->pieces as $id => $piece) {
            $track = [
                'id' => $id, 'color' => $piece['color'] === 0 ? 'w' : 'b', 'kind' => $piece['kind'], 'square' => self::name($piece['square']), 'moved' => $piece['moved'],
                'frames' => [], 'readyFrom' => $piece['readyFrom'], 'readyAt' => $piece['readyAt'], 'goneAt' => null, 'queenAt' => null,
            ];
            if ($piece['order'] !== null) {
                $track['frames'][] = [$piece['order']['start'], $piece['square'] & 7, $piece['square'] >> 3];
            }
            $tracks[$id] = $track;
        }
        foreach ($future->log as $event) {
            $id = $event['piece'];
            if ($event['type'] === 'captured') {
                $tracks[$id]['goneAt'] = $event['at'];
                if (count($tracks[$id]['frames']) === 1) {
                    $tracks[$id]['frames'][] = $this->positionAt($id, $event['at']);
                }
            } elseif ($event['type'] === 'promoted') {
                $tracks[$id]['queenAt'] = $event['at'];
            } else {
                $square = $event['square'];
                if ($event['stopped'] !== null) {
                    // Halverwege bleek het volgende veld bezet: nog even terug.
                    $tracks[$id]['frames'][] = $this->positionAt($id, $event['at']);
                    $tracks[$id]['frames'][] = [$event['at'] + 150, $square & 7, $square >> 3];
                } else {
                    $tracks[$id]['frames'][] = [$event['at'], $square & 7, $square >> 3];
                }
                $tracks[$id]['readyFrom'] = $event['at'];
                $tracks[$id]['readyAt'] = $event['at'] + $this->speed['rest'];
            }
        }

        foreach ($tracks as $id => $track) {
            if (count($track['frames']) === 1) {
                // Nog onderweg op het moment dat er een koning valt.
                $order = $this->pieces[$id]['order'];
                $tracks[$id]['frames'][] = $this->positionAt($id, $order['start'] + ($track['kind'] === 'n' ? $this->speed['jump'] : count($order['path']) * $this->speed['step']));
            }
        }

        return array_values($tracks);
    }

    /** @return array{int, float, float} waar een stuk dat nu beweegt is op een later moment */
    private function positionAt(int $id, int $time): array
    {
        $piece = $this->pieces[$id];
        $path = $piece['order']['path'];
        [$x, $y] = [$piece['square'] & 7, $piece['square'] >> 3];
        $end = $path[count($path) - 1];
        $done = ($time - $piece['order']['start']) / ($piece['kind'] === 'n' ? $this->speed['jump'] : count($path) * $this->speed['step']);

        return [$time, round($x + (($end & 7) - $x) * $done, 3), round($y + (($end >> 3) - $y) * $done, 3)];
    }
}
