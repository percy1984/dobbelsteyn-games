<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Zesde kaart voor twee tot tien spelers, zie docs/zesde-kaart.md.
 *
 * Iedereen kiest tegelijk een kaart; daarna worden de kaarten van laag naar hoog aangelegd. Spelers staan
 * in de staat op volgorde (0, 1, 2, ...); `players` vertaalt die naar plaatsnummers.
 *
 * Staat: ['players' => list<int>, 'end' => string, 'deck' => string, 'round' => int, 'phase' => 'choose'|'takeRow'|'over',
 *         'hands' => list<list<int>>, 'chosen' => list<?int>, 'rows' => list<list<int>>,
 *         'queue' => list<[kaart, speler]> (onthuld, nog aan te leggen), 'seen' => list<int> (deze ronde onthuld),
 *         'points' => list<int>, 'roundPoints' => list<int>]
 */
final class SixthCard implements EventedGame
{
    public const HAND = 10;
    public const ROWS = 4;
    /** Een rij heeft hooguit vijf kaarten; de zesde pakt ze. */
    public const ROW_LENGTH = 5;
    private const HIGHEST = 104;

    private readonly SixthCardBot $bot;

    public function __construct()
    {
        $this->bot = new SixthCardBot();
    }

    public function slug(): string
    {
        return 'zesde-kaart';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 10;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'end', 'type' => 'choice', 'default' => '66', 'choices' => ['66', '33', '100', 'one-round', 'three-rounds']],
            ['key' => 'deck', 'type' => 'choice', 'default' => 'all', 'choices' => ['all', 'tactical']],
        ];
    }

    public function normalizeSettings(array $settings): array
    {
        $normalized = [];
        foreach ($this->settingsSchema() as $field) {
            $value = $settings[$field['key']] ?? $field['default'];
            if (!in_array($value, $field['choices'], true)) {
                throw new InvalidArgumentException("Ongeldige waarde voor {$field['key']}.");
            }
            $normalized[$field['key']] = $value;
        }

        return $normalized;
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $count = count($seatNos);
        if ($count < $this->minPlayers() || $count > $this->maxPlayers()) {
            throw new InvalidArgumentException('Zesde kaart is voor twee tot tien spelers.');
        }
        $settings = $this->normalizeSettings($settings);

        return self::deal([
            'players' => array_values($seatNos),
            'end' => $settings['end'],
            'deck' => $settings['deck'],
            'round' => 0,
            'points' => array_fill(0, $count, 0),
        ], $rng);
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, $state['players'], true);
        $players = [];
        foreach ($state['players'] as $i => $seat) {
            $players[] = [
                'seat' => $seat,
                'points' => $state['points'][$i],
                'roundPoints' => $state['roundPoints'][$i],
                // Dat iemand gekozen heeft is openbaar, wat hij koos niet.
                'chosen' => $state['chosen'][$i] !== null,
            ];
        }

        return [
            'round' => $state['round'],
            'end' => $state['end'],
            'phase' => $state['phase'],
            'rows' => $state['rows'],
            'players' => $players,
            'hand' => $me === false ? [] : $state['hands'][$me],
            'yourChoice' => $me === false ? null : $state['chosen'][$me],
            'queue' => self::publicQueue($state),
        ];
    }

    public function activeSeats(array $state): array
    {
        return match ($state['phase']) {
            'choose' => array_values(array_filter($state['players'], static fn (int $i): bool => $state['chosen'][$i] === null, ARRAY_FILTER_USE_KEY)),
            'takeRow' => [$state['players'][$state['queue'][0][1]]],
            default => [],
        };
    }

    public function isFreeMove(array $state, array $move): bool
    {
        return false;
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        return $this->applyStep($state, $seatNo, $move, $rng, 0)->state;
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        if ($state['phase'] === 'over') {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if (!in_array($seatNo, $this->activeSeats($state), true)) {
            throw new InvalidMove($state['phase'] === 'choose' ? 'Je hebt al een kaart gekozen.' : 'Je bent niet aan de beurt.');
        }
        $player = (int) array_search($seatNo, $state['players'], true);

        return $state['phase'] === 'choose'
            ? $this->choose($state, $player, $move, $rng)
            : $this->takeRow($state, $player, $move, $rng);
    }

    public function outcome(array $state): ?array
    {
        if ($state['phase'] !== 'over') {
            return null;
        }
        $lowest = min($state['points']);

        return ['winners' => array_values(array_filter($state['players'], static fn (int $i): bool => $state['points'][$i] === $lowest, ARRAY_FILTER_USE_KEY))];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if (!in_array($seatNo, $this->activeSeats($state), true)) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }
        if ($state['phase'] === 'takeRow') {
            return ['type' => 'takeRow', 'row' => $this->bot->row($state['rows'], array_column($state['queue'], 0), $level, $rng)];
        }

        // De bot krijgt alleen wat een speler aan tafel ook weet: zijn hand, de rijen en wat er al gespeeld is.
        $player = (int) array_search($seatNo, $state['players'], true);
        $hand = $state['hands'][$player];
        $unseen = array_values(array_diff(range(1, self::highest($state['deck'], count($state['players']))), $hand, $state['seen']));

        return ['type' => 'choose', 'card' => $this->bot->card($hand, $state['rows'], $unseen, count($state['players']) - 1, $level, $rng)];
    }

    /** Strafpunten van een kaart. */
    public static function pointsOf(int $card): int
    {
        return match (true) {
            $card === 55 => 7,
            $card % 11 === 0 => 5,
            $card % 10 === 0 => 3,
            $card % 5 === 0 => 2,
            default => 1,
        };
    }

    /** @param list<int> $cards */
    public static function sum(array $cards): int
    {
        return array_sum(array_map(self::pointsOf(...), $cards));
    }

    /**
     * De rij waar een kaart bij hoort: die met de hoogste laatste kaart onder de kaart. Null als de kaart
     * lager is dan alle rijen.
     *
     * @param list<list<int>> $rows
     */
    public static function rowFor(array $rows, int $card): ?int
    {
        $best = null;
        $highest = 0;
        foreach ($rows as $i => $row) {
            $last = $row[count($row) - 1];
            if ($last < $card && $last > $highest) {
                $best = $i;
                $highest = $last;
            }
        }

        return $best;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private function choose(array $state, int $player, array $move, Rng $rng): GameStep
    {
        $card = $move['card'] ?? null;
        if (($move['type'] ?? null) !== 'choose' || !in_array($card, $state['hands'][$player], true)) {
            throw new InvalidMove('Kies een kaart uit je hand.');
        }
        $state['chosen'][$player] = $card;
        if (in_array(null, $state['chosen'], true)) {
            return new GameStep($state, []);
        }

        // De laatste heeft gekozen: alles tegelijk omdraaien.
        foreach ($state['chosen'] as $i => $chosen) {
            $state['queue'][] = [$chosen, $i];
            $state['seen'][] = $chosen;
            $state['hands'][$i] = array_values(array_diff($state['hands'][$i], [$chosen]));
        }
        sort($state['queue']);

        return self::resolve($state, [['type' => 'revealed', 'cards' => self::publicQueue($state)]], $rng);
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private function takeRow(array $state, int $player, array $move, Rng $rng): GameStep
    {
        $row = $move['row'] ?? null;
        if (($move['type'] ?? null) !== 'takeRow' || !is_int($row) || $row < 0 || $row >= self::ROWS) {
            throw new InvalidMove('Kies een rij om te pakken.');
        }
        [$card] = array_shift($state['queue']);
        $state['phase'] = 'choose';
        [$state, $event] = self::take($state, $player, $card, $row);

        return self::resolve($state, [$event], $rng);
    }

    /**
     * Legt de onthulde kaarten aan, tot het klaar is of iemand een rij moet kiezen.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private static function resolve(array $state, array $events, Rng $rng): GameStep
    {
        while ($state['queue'] !== []) {
            [$card, $player] = $state['queue'][0];
            $row = self::rowFor($state['rows'], $card);
            if ($row === null) {
                $state['phase'] = 'takeRow';

                return new GameStep($state, $events);
            }
            array_shift($state['queue']);
            if (count($state['rows'][$row]) === self::ROW_LENGTH) {
                [$state, $events[]] = self::take($state, $player, $card, $row);
            } else {
                $state['rows'][$row][] = $card;
                $events[] = self::placed($state, $player, $card, $row, 0);
            }
        }

        $state['chosen'] = array_fill(0, count($state['players']), null);
        if ($state['hands'][0] !== []) {
            return new GameStep($state, $events);
        }

        $events[] = [
            'type' => 'roundEnded',
            'round' => $state['round'],
            'scores' => array_map(static fn (int $seat, int $round, int $total): array => ['seat' => $seat, 'round' => $round, 'total' => $total], $state['players'], $state['roundPoints'], $state['points']),
        ];
        if (self::isFinished($state)) {
            $state['phase'] = 'over';

            return new GameStep($state, $events);
        }
        $next = self::deal($state, $rng);

        return new GameStep($next->state, [...$events, ...$next->events]);
    }

    /**
     * De speler pakt een rij; zijn kaart begint de rij opnieuw.
     *
     * @param array<string, mixed> $state
     * @return array{array<string, mixed>, array<string, mixed>}
     */
    private static function take(array $state, int $player, int $card, int $row): array
    {
        $points = self::sum($state['rows'][$row]);
        $state['rows'][$row] = [$card];
        $state['points'][$player] += $points;
        $state['roundPoints'][$player] += $points;

        return [$state, self::placed($state, $player, $card, $row, $points)];
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private static function placed(array $state, int $player, int $card, int $row, int $points): array
    {
        return [
            'type' => 'placed',
            'seat' => $state['players'][$player],
            'card' => $card,
            'row' => $row,
            // Meer dan 0: de speler pakte de rij die er lag.
            'points' => $points,
            'total' => $state['points'][$player],
            'rows' => $state['rows'],
        ];
    }

    /** @param array<string, mixed> $state */
    private static function deal(array $state, Rng $rng): GameStep
    {
        $count = count($state['players']);
        $cards = $rng->shuffle(range(1, self::highest($state['deck'], $count)));
        $hands = [];
        for ($i = 0; $i < $count; $i++) {
            $hand = array_splice($cards, 0, self::HAND);
            sort($hand);
            $hands[] = $hand;
        }
        $rows = array_splice($cards, 0, self::ROWS);
        sort($rows);
        $state = [
            ...$state,
            'round' => $state['round'] + 1,
            'phase' => 'choose',
            'hands' => $hands,
            'chosen' => array_fill(0, $count, null),
            'rows' => array_map(static fn (int $card): array => [$card], $rows),
            'queue' => [],
            'seen' => $rows,
            'roundPoints' => array_fill(0, $count, 0),
        ];

        return new GameStep($state, [['type' => 'dealt', 'round' => $state['round'], 'rows' => $state['rows']]]);
    }

    /** De hoogste kaart in het spel; tactisch spelen gebruikt alleen de kaarten die echt gedeeld worden. */
    private static function highest(string $deck, int $players): int
    {
        return $deck === 'tactical' ? $players * self::HAND + self::ROWS : self::HIGHEST;
    }

    /** @param array<string, mixed> $state */
    private static function isFinished(array $state): bool
    {
        return match ($state['end']) {
            'one-round' => true,
            'three-rounds' => $state['round'] >= 3,
            default => max($state['points']) >= (int) $state['end'],
        };
    }

    /**
     * @param array<string, mixed> $state
     * @return list<array{seat: int, card: int}>
     */
    private static function publicQueue(array $state): array
    {
        return array_map(static fn (array $item): array => ['seat' => $state['players'][$item[1]], 'card' => $item[0]], $state['queue']);
    }
}
