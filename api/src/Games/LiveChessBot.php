<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Schaken zonder beurten. Een bot kijkt af en toe naar het bord en geeft dan een paar stukken
 * een opdracht. Hij beoordeelt een opdracht door het bord vooruit te laten lopen alsof niemand verder iets
 * doet, en kijkt daarna wat het stuk in zijn wachttijd te vrezen heeft.
 */
final class LiveChessBot
{
    private const VALUE = ['p' => 1.0, 'n' => 3.0, 'b' => 3.0, 'r' => 5.0, 'q' => 9.0, 'k' => 100.0];

    /** Zoveel later dan een mens ziet een bot dat er iets vertrokken is. */
    private const NOTICE_MS = 300;

    /**
     *  - `pause`: tijd tussen twee keer kijken, op normale snelheid
     *  - `orders`: hoeveel stukken tegelijk onderweg mogen zijn
     *  - `sight`: kans in procenten dat hij gevaar voor een stuk opmerkt
     *  - `king`: dezelfde kans voor de koning
     *  - `attack`: hoe graag hij stukken aanvalt die niet weg kunnen
     */
    private const PROFILES = [
        1 => ['pause' => 6000, 'orders' => 1, 'sight' => 0, 'king' => 0, 'attack' => 0.0],
        2 => ['pause' => 5000, 'orders' => 1, 'sight' => 0, 'king' => 0, 'attack' => 0.0],
        3 => ['pause' => 4000, 'orders' => 1, 'sight' => 0, 'king' => 30, 'attack' => 0.0],
        4 => ['pause' => 3200, 'orders' => 2, 'sight' => 0, 'king' => 60, 'attack' => 0.0],
        5 => ['pause' => 2600, 'orders' => 2, 'sight' => 30, 'king' => 100, 'attack' => 0.0],
        6 => ['pause' => 2100, 'orders' => 2, 'sight' => 50, 'king' => 100, 'attack' => 0.04],
        7 => ['pause' => 1700, 'orders' => 3, 'sight' => 70, 'king' => 100, 'attack' => 0.04],
        8 => ['pause' => 1300, 'orders' => 3, 'sight' => 85, 'king' => 100, 'attack' => 0.06],
        9 => ['pause' => 1000, 'orders' => 4, 'sight' => 95, 'king' => 100, 'attack' => 0.08],
        10 => ['pause' => 800, 'orders' => 5, 'sight' => 100, 'king' => 100, 'attack' => 0.08],
    ];

    private readonly int $level;

    public function __construct(int $level)
    {
        $this->level = max(1, min(10, $level));
    }

    /**
     * Hoe lang tot de bot weer kijkt.
     *
     * @param array{step: int, jump: int, rest: int, quiet: int} $speed
     */
    public function pause(array $speed, Rng $rng): int
    {
        $factor = match (true) {
            $speed['step'] > 1000 => 2.0,
            $speed['step'] < 1000 => 0.6,
            default => 1.0,
        };

        return (int) (self::PROFILES[$this->level]['pause'] * $factor * $rng->int(75, 125) / 100);
    }

    /** Geeft hooguit een stuk opdracht. */
    public function play(LiveBoard $board, int $color, Rng $rng): void
    {
        $profile = self::PROFILES[$this->level];
        $moving = 0;
        $options = [];
        foreach ($board->pieces as $id => $piece) {
            if ($piece['color'] !== $color) {
                continue;
            }
            if ($piece['order'] !== null) {
                $moving++;
            } elseif ($board->isReady($piece)) {
                foreach ($board->targets($id) as $to => $path) {
                    if (!$this->blocked($board, $piece, $path)) {
                        $options[] = [$id, $to];
                    }
                }
            }
        }
        if ($options === [] || $moving >= $profile['orders']) {
            return;
        }
        if (BotErrors::happens($this->level, $rng)) {
            [$id, $to] = $rng->pick($options);
            $board->order($id, $to);

            return;
        }

        // Wat pas net vertrokken is, heeft de bot nog niet gezien.
        $seen = clone $board;
        foreach ($seen->pieces as $id => $piece) {
            if ($piece['color'] !== $color && $piece['order'] !== null && $piece['order']['start'] > $board->time - self::NOTICE_MS) {
                $seen->pieces[$id]['order'] = null;
            }
        }
        $sees = [];
        foreach ($board->pieces as $id => $piece) {
            $sees[$id] = $rng->int(1, 100) <= $profile[$piece['kind'] === 'k' ? 'king' : 'sight'];
        }

        $before = $this->balance($seen, null, $color, $sees);
        $best = null;
        $bestScore = 0.0;
        foreach ($options as [$id, $to]) {
            $score = $this->balance($seen, [$id, $to], $color, $sees) - $before + $rng->int(0, 10) / 100;
            if ($score > $bestScore) {
                [$best, $bestScore] = [[$id, $to], $score];
            }
        }
        if ($best !== null) {
            $board->order($best[0], $best[1]);
        }
    }

    /**
     * Staat er een eigen stuk in de weg dat stilstaat? Een paard springt daar alleen op als het moet, dus nooit.
     *
     * @param array<string, mixed> $piece
     * @param list<int> $path
     */
    private function blocked(LiveBoard $board, array $piece, array $path): bool
    {
        foreach ($board->pieces as $other) {
            if ($other['order'] === null && in_array($other['square'], $path, true)
                && ($other['color'] === $piece['color'] || ($piece['kind'] === 'p' && ($other['square'] & 7) === ($piece['square'] & 7)))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Hoe goed het bord is voor deze kleur als deze opdracht (of geen) gegeven wordt en verder alles uitloopt.
     *
     * @param array{int, int}|null $order
     * @param array<int, bool> $sees van welke eigen stukken de bot gevaar opmerkt
     */
    private function balance(LiveBoard $board, ?array $order, int $color, array $sees): float
    {
        $future = clone $board;
        $future->log = [];
        if ($order !== null) {
            $future->order($order[0], $order[1]);
        }
        $future->advance(LiveBoard::NEVER);

        $score = 0.0;
        foreach ($future->pieces as $piece) {
            $score += ($piece['color'] === $color ? 1 : -1) * (self::VALUE[$piece['kind']] + $this->place($piece));
        }
        // Eigen verlies dat hij niet ziet aankomen telt niet mee.
        foreach ($future->log as $event) {
            if ($event['type'] === 'captured' && $event['color'] === $color && $event['byColor'] !== $color && !$sees[$event['piece']]) {
                $score += self::VALUE[$event['kind']];
            }
        }
        if ($order === null || !isset($future->pieces[$order[0]])) {
            return $score;
        }

        $piece = $future->pieces[$order[0]];
        if ($sees[$order[0]]) {
            $score -= $this->risk($future, $order[0], $piece);
        }

        return $score + $this->threat($future, $order[0], $piece);
    }

    /**
     * Kleine voorkeur voor het midden en voor pionnen die opschuiven.
     *
     * @param array<string, mixed> $piece
     */
    private function place(array $piece): float
    {
        [$x, $y] = [$piece['square'] & 7, $piece['square'] >> 3];
        $advance = $piece['color'] === 0 ? $y : 7 - $y;
        $centre = 3.5 - max(abs($x - 3.5), abs($y - 3.5));

        return match ($piece['kind']) {
            'p' => 0.02 * $advance * $advance + 0.03 * $centre,
            'k' => -0.1 * $advance,
            default => 0.1 * $centre,
        };
    }

    /**
     * Wat het kost dat de ander dit stuk kan slaan voordat het weer weg kan.
     *
     * @param array<string, mixed> $piece
     */
    private function risk(LiveBoard $board, int $id, array $piece): float
    {
        $cheapest = null;
        $covered = false;
        foreach ($board->pieces as $otherId => $other) {
            if ($otherId === $id) {
                continue;
            }
            $time = $this->reach($board, $other, $piece['square']);
            if ($time === null) {
                continue;
            }
            if ($other['color'] === $piece['color']) {
                $covered = true;
            } elseif (max($other['readyAt'], $board->time) + $time <= $piece['readyAt']) {
                $cheapest = min($cheapest ?? 100.0, self::VALUE[$other['kind']]);
            }
        }
        if ($cheapest === null) {
            return 0.0;
        }
        $value = self::VALUE[$piece['kind']];

        return $covered ? max(0.0, $value - 0.8 * $cheapest) : 0.9 * $value;
    }

    /**
     * Hoeveel het oplevert dat dit stuk straks iets kan aanvallen, het meest als dat niet weg kan.
     *
     * @param array<string, mixed> $piece
     */
    private function threat(LiveBoard $board, int $id, array $piece): float
    {
        $weight = self::PROFILES[$this->level]['attack'];
        if ($weight === 0.0) {
            return 0.0;
        }
        $total = 0.0;
        foreach ($board->pieces as $other) {
            if ($other['color'] !== $piece['color'] && $this->reach($board, $piece, $other['square']) !== null) {
                $total += min(12.0, self::VALUE[$other['kind']]);
            }
        }

        return $weight * $total;
    }

    /**
     * Hoe lang dit stuk erover doet om op dit veld te slaan, of null als het er niet bij kan.
     *
     * @param array<string, mixed> $piece
     */
    private function reach(LiveBoard $board, array $piece, int $square): ?int
    {
        [$dx, $dy] = [($square & 7) - ($piece['square'] & 7), ($square >> 3) - ($piece['square'] >> 3)];
        [$ax, $ay] = [abs($dx), abs($dy)];
        $steps = max($ax, $ay);
        if ($steps === 0) {
            return null;
        }
        if ($piece['kind'] === 'n') {
            return $ax * $ay === 2 ? $board->speed['jump'] : null;
        }
        $fits = match ($piece['kind']) {
            'p' => $ax === 1 && $dy === ($piece['color'] === 0 ? 1 : -1),
            'k' => $steps === 1,
            'b' => $ax === $ay,
            'r' => $ax === 0 || $ay === 0,
            default => $ax === $ay || $ax === 0 || $ay === 0,
        };
        if (!$fits) {
            return null;
        }
        $stride = ($dy <=> 0) * 8 + ($dx <=> 0);
        foreach ($board->pieces as $other) {
            for ($i = 1; $i < $steps; $i++) {
                if ($other['square'] === $piece['square'] + $i * $stride) {
                    return null;
                }
            }
        }

        return $steps * $board->speed['step'] - intdiv($board->speed['step'], 2);
    }
}
