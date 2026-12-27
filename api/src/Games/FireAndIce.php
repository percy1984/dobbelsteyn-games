<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Vuur en IJs voor twee spelers, zie docs/vuur-en-ijs.md.
 *
 * Staat: ['players' => [vuur, ijs] (plaatsnummers), 'cells' => 49 tekens, 'owners' => 7 tekens,
 *         'turn' => 0|1, 'lastMove' => null|array, 'skipped' => null|int]
 * 'skipped' is de plaats die een beurt moest overslaan, tot die speler weer gezet heeft.
 * '0' is vuur, '1' is ijs, '.' is leeg. Plek h van eiland i staat op i * 7 + h. Zowel de eilanden als de
 * plekken op een eiland liggen in dezelfde driehoek:
 *
 *            0
 *         1     2
 *            4
 *     3      6      5
 */
final class FireAndIce implements Game
{
    /** De zes rechte lijnen en de ring. Twee lijnen hebben altijd precies één plek gemeen. */
    public const LINES = [[0, 1, 3], [0, 2, 5], [3, 6, 5], [0, 4, 6], [3, 4, 2], [5, 4, 1], [1, 2, 6]];

    /** @var array<string, string> eigenaar per invulling van een eiland (of van de zeven eilanden samen) */
    private static array $ownerOf = [];

    private readonly FireAndIceBot $bot;

    /** @param float $botBudgetMs hoelang een bot over een zet mag nadenken */
    public function __construct(float $botBudgetMs = 700)
    {
        $this->bot = new FireAndIceBot($botBudgetMs);
    }

    public function slug(): string
    {
        return 'vuur-en-ijs';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 2;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'starter', 'type' => 'choice', 'default' => 'random', 'choices' => ['random', 'first', 'second']],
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
        if (count($seatNos) !== 2) {
            throw new InvalidArgumentException('Vuur en IJs heeft precies twee spelers nodig.');
        }
        $players = array_values($seatNos);
        $starter = match ($this->normalizeSettings($settings)['starter']) {
            'first' => 0,
            'second' => 1,
            default => $rng->int(0, 1),
        };
        $cells = str_repeat('.', 49);
        $cells[4 * 7 + 4] = '0';

        return [
            // Wie begint, speelt vuur.
            'players' => [$players[$starter], $players[1 - $starter]],
            'cells' => $cells,
            'owners' => str_repeat('.', 7),
            'turn' => 0,
            'lastMove' => null,
            'skipped' => null,
        ];
    }

    public function view(array $state, int $seatNo): array
    {
        $winner = self::winner($state['owners']);
        $side = static fn (string $cell): ?string => match ($cell) {
            '0' => 'fire',
            '1' => 'ice',
            default => null,
        };

        return [
            'fireSeat' => $state['players'][0],
            'iceSeat' => $state['players'][1],
            'islands' => array_map(static fn (string $island): array => array_map($side, str_split($island)), str_split($state['cells'], 7)),
            'owners' => array_map($side, str_split($state['owners'])),
            'turnSeat' => $winner === null ? $state['players'][$state['turn']] : null,
            'winnerSeat' => $winner === null ? null : $state['players'][$winner],
            'line' => self::line($state['owners']),
            'lastMove' => $state['lastMove'],
            'skippedSeat' => $state['skipped'],
        ];
    }

    public function activeSeats(array $state): array
    {
        return self::winner($state['owners']) === null ? [$state['players'][$state['turn']]] : [];
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        if (self::winner($state['owners']) !== null) {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        $from = self::place($move['from'] ?? null);
        $to = self::place($move['to'] ?? null);
        if (($move['type'] ?? null) !== 'move' || $from === null || $to === null) {
            throw new InvalidMove('Kies een pion en een lege plek.');
        }
        if ($state['cells'][$from] !== (string) $state['turn']) {
            throw new InvalidMove('Kies een van je eigen pionnen.');
        }
        if ($state['cells'][$to] !== '.') {
            throw new InvalidMove('Die plek is niet leeg.');
        }
        if (intdiv($from, 7) !== intdiv($to, 7) && $from % 7 !== $to % 7) {
            throw new InvalidMove('Op een ander eiland mag je alleen naar dezelfde plek.');
        }

        $next = self::play($state, $from, $to);
        $next['lastMove'] = ['seat' => $seatNo, 'from' => $move['from'], 'to' => $move['to']];
        if (self::winner($next['owners']) === null && $next['turn'] === $state['turn']) {
            // De ander kon niets, dus dezelfde speler is nog een keer.
            $next['skipped'] = $state['players'][1 - $state['turn']];
        } elseif ($state['skipped'] === $seatNo) {
            $next['skipped'] = null;
        }

        return $next;
    }

    public function outcome(array $state): ?array
    {
        $winner = self::winner($state['owners']);

        return $winner === null ? null : ['winners' => [$state['players'][$winner]]];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }
        [$from, $to] = $this->bot->move($state, $level, $rng);

        return ['type' => 'move', 'from' => [intdiv($from, 7), $from % 7], 'to' => [intdiv($to, 7), $to % 7]];
    }

    /**
     * Voert een zet uit zonder te controleren of hij mag (ook voor de bot).
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public static function play(array $state, int $from, int $to): array
    {
        $state['cells'][$to] = (string) $state['turn'];
        $state['cells'][$from] = (string) (1 - $state['turn']);
        foreach ([intdiv($from, 7), intdiv($to, 7)] as $island) {
            $state['owners'][$island] = self::ownerOf(substr($state['cells'], $island * 7, 7));
        }
        // Wie niets kan, slaat over. Zolang er een lege plek is, kan minstens een van de twee spelers iets.
        if (self::canMove($state['cells'], 1 - $state['turn'])) {
            $state['turn'] = 1 - $state['turn'];
        }

        return $state;
    }

    /**
     * Alle zetten van een speler, als paren van plekken (0 tot en met 48).
     *
     * @return list<array{int, int}>
     */
    public static function moves(string $cells, int $player): array
    {
        $moves = [];
        $own = (string) $player;
        for ($from = 0; $from < 49; $from++) {
            if ($cells[$from] !== $own) {
                continue;
            }
            $hole = $from % 7;
            $first = $from - $hole;
            for ($i = 0; $i < 7; $i++) {
                if ($cells[$first + $i] === '.') {
                    $moves[] = [$from, $first + $i];
                }
                if ($cells[$i * 7 + $hole] === '.') {
                    $moves[] = [$from, $i * 7 + $hole];
                }
            }
        }

        return $moves;
    }

    /** Wie een lijn van drie heeft: '0', '1' of '.' (niemand). Geldt voor een eiland en voor de eilanden samen. */
    public static function ownerOf(string $seven): string
    {
        return self::$ownerOf[$seven] ??= (static function () use ($seven): string {
            $line = self::line($seven);

            return $line === null ? '.' : $seven[$line[0]];
        })();
    }

    /** De speler (0 of 1) met drie eilanden op een lijn. */
    public static function winner(string $owners): ?int
    {
        $owner = self::ownerOf($owners);

        return $owner === '.' ? null : (int) $owner;
    }

    /** @return array{int, int, int}|null */
    private static function line(string $seven): ?array
    {
        foreach (self::LINES as $line) {
            [$a, $b, $c] = $line;
            if ($seven[$a] !== '.' && $seven[$a] === $seven[$b] && $seven[$a] === $seven[$c]) {
                return $line;
            }
        }

        return null;
    }

    private static function canMove(string $cells, int $player): bool
    {
        $own = (string) $player;
        for ($from = 0; $from < 49; $from++) {
            if ($cells[$from] !== $own) {
                continue;
            }
            $hole = $from % 7;
            for ($i = 0; $i < 7; $i++) {
                if ($cells[$from - $hole + $i] === '.' || $cells[$i * 7 + $hole] === '.') {
                    return true;
                }
            }
        }

        return false;
    }

    /** Eiland en plek als één getal, of null als het geen plek op het bord is. */
    private static function place(mixed $place): ?int
    {
        if (!is_array($place) || !array_is_list($place) || count($place) !== 2) {
            return null;
        }
        [$island, $hole] = $place;
        if (!is_int($island) || !is_int($hole) || $island < 0 || $island > 6 || $hole < 0 || $hole > 6) {
            return null;
        }

        return $island * 7 + $hole;
    }
}
