<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Mancala (de variant Kalah) voor twee spelers, zie docs/mancala.md.
 *
 * Staat: ['players' => [seatNo, seatNo], 'board' => 14 x int, 'turn' => 0|1, 'capture' => bool,
 *         'over' => bool, 'lastMove' => null|array]
 * Het bord loopt in de zaairichting rond: 0-5 zijn de kuiltjes van speler 0 en 6 is zijn bak, 7-12 de
 * kuiltjes van speler 1 en 13 zijn bak. Kuiltje i ligt tegenover kuiltje 12 - i.
 */
final class Mancala implements EventedGame
{
    public const PITS = 6;
    private const SIZE = 14;

    private readonly MancalaBot $bot;

    /** @param float $botBudgetMs hoelang een bot over een zet mag nadenken; met extra beurten doet hij er meer achter elkaar */
    public function __construct(float $botBudgetMs = 300)
    {
        $this->bot = new MancalaBot($botBudgetMs);
    }

    public function slug(): string
    {
        return 'mancala';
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
            ['key' => 'seeds', 'type' => 'choice', 'default' => '4', 'choices' => ['3', '4', '5', '6']],
            ['key' => 'capture', 'type' => 'choice', 'default' => 'on', 'choices' => ['on', 'off']],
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
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        if (count($seatNos) !== 2) {
            throw new InvalidArgumentException('Mancala heeft precies twee spelers nodig.');
        }
        $settings = $this->normalizeSettings($settings);
        $side = [...array_fill(0, self::PITS, (int) $settings['seeds']), 0];

        return new GameStep([
            'players' => array_values($seatNos),
            'board' => [...$side, ...$side],
            'turn' => match ($settings['starter']) {
                'first' => 0,
                'second' => 1,
                default => $rng->int(0, 1),
            },
            'capture' => $settings['capture'] === 'on',
            'over' => false,
            'lastMove' => null,
        ], [['type' => 'started']]);
    }

    public function view(array $state, int $seatNo): array
    {
        $winner = $this->winner($state);

        return [
            'players' => $state['players'],
            'board' => $state['board'],
            'capture' => $state['capture'],
            'turnSeat' => $state['over'] ? null : $state['players'][$state['turn']],
            'winnerSeat' => $winner === null ? null : $state['players'][$winner],
            'lastMove' => $state['lastMove'],
        ];
    }

    public function activeSeats(array $state): array
    {
        return $state['over'] ? [] : [$state['players'][$state['turn']]];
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
        if ($state['over']) {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        $pit = $move['pit'] ?? null;
        if (($move['type'] ?? null) !== 'sow' || !is_int($pit) || $pit < 0 || $pit >= self::PITS) {
            throw new InvalidMove('Kies een van je eigen kuiltjes.');
        }
        if ($state['board'][$state['turn'] * 7 + $pit] === 0) {
            throw new InvalidMove('Dit kuiltje is leeg.');
        }

        $before = $state['board'];
        $sown = self::sow($before, $state['turn'], $pit, $state['capture']);
        $state['board'] = $sown['board'];
        $state['over'] = $sown['over'];
        $state['lastMove'] = [
            'seat' => $seatNo,
            'pit' => $pit,
            'count' => count($sown['path']),
            'again' => $sown['again'],
            'captured' => $sown['captured'],
        ];
        if (!$sown['again']) {
            $state['turn'] = 1 - $state['turn'];
        }

        return new GameStep($state, [[
            'type' => 'sown',
            'seat' => $seatNo,
            'pit' => $pit,
            // Alles wat een client nodig heeft om de zet te laten zien, zonder de regels na te rekenen.
            'before' => $before,
            'path' => $sown['path'],
            'after' => $sown['board'],
            'again' => $sown['again'],
            'captured' => $sown['captured'],
        ]]);
    }

    public function outcome(array $state): ?array
    {
        if (!$state['over']) {
            return null;
        }
        $winner = $this->winner($state);

        return ['winners' => $winner === null ? [] : [$state['players'][$winner]]];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }

        return ['type' => 'sow', 'pit' => $this->bot->move($state, $level, $rng)];
    }

    /**
     * Zaait een kuiltje leeg volgens de regels, zonder te controleren of het mag (ook voor de bot).
     *
     * @param list<int> $board
     * @return array{board: list<int>, path: list<int>, again: bool, captured: int, over: bool}
     */
    public static function sow(array $board, int $player, int $pit, bool $capture): array
    {
        $ownStore = $player * 7 + self::PITS;
        $otherStore = (1 - $player) * 7 + self::PITS;
        $position = $player * 7 + $pit;
        $seeds = $board[$position];
        $board[$position] = 0;

        $path = [];
        while ($seeds > 0) {
            $position = ($position + 1) % self::SIZE;
            if ($position === $otherStore) {
                continue;
            }
            $board[$position]++;
            $path[] = $position;
            $seeds--;
        }

        // De laatste steen in een leeg eigen kuiltje slaat wat ertegenover ligt.
        $captured = 0;
        $opposite = 12 - $position;
        $onOwnSide = intdiv($position, 7) === $player && $position !== $ownStore;
        if ($capture && $onOwnSide && $board[$position] === 1 && $board[$opposite] > 0) {
            $captured = $board[$opposite] + 1;
            $board[$ownStore] += $captured;
            $board[$position] = 0;
            $board[$opposite] = 0;
        }

        $over = self::inPits($board, 0) === 0 || self::inPits($board, 1) === 0;
        if ($over) {
            foreach ([0, 1] as $side) {
                $board[$side * 7 + self::PITS] += self::inPits($board, $side);
                for ($i = 0; $i < self::PITS; $i++) {
                    $board[$side * 7 + $i] = 0;
                }
            }
        }

        return [
            'board' => $board,
            'path' => $path,
            'again' => !$over && $position === $ownStore,
            'captured' => $captured,
            'over' => $over,
        ];
    }

    /** @param list<int> $board */
    public static function inPits(array $board, int $player): int
    {
        return array_sum(array_slice($board, $player * 7, self::PITS));
    }

    /** @param array<string, mixed> $state */
    private function winner(array $state): ?int
    {
        if (!$state['over']) {
            return null;
        }

        return match ($state['board'][6] <=> $state['board'][13]) {
            1 => 0,
            -1 => 1,
            default => null,
        };
    }
}
