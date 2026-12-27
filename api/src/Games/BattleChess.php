<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Vechtschaak: gewoon schaken, waarbij het scherm van elke slag een gevecht maakt. Zie
 * `docs/vechtschaak.md`.
 *
 * Staat:
 *  - `players` plaatsnummers: eerst wit, dan zwart
 *  - `fen` de stand
 *  - `positions` hoe vaak elke stelling er was sinds de laatste slag of pionzet (voor herhaling)
 *  - `moves` alle zetten, voor de zettenlijst
 *  - `captured` geslagen stukken per kleur van de slager
 *  - `offer` index van de speler die remise aanbiedt, `offerFrom` per speler vanaf welke zet dat weer mag
 *  - `end` null, of de reden en de index van de winnaar
 */
final class BattleChess implements EventedGame
{
    /** Na een afgewezen remisevoorstel mag je pas na zoveel eigen zetten weer vragen. */
    private const OFFER_PAUSE = 5;

    private const PROMOTIONS = ['q' => ChessBoard::QUEEN, 'r' => ChessBoard::ROOK, 'b' => ChessBoard::BISHOP, 'n' => ChessBoard::KNIGHT];

    public function __construct(private readonly float $botBudgetMs = 900.0)
    {
    }

    public function slug(): string
    {
        return 'vechtschaak';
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
            ['key' => 'color', 'type' => 'choice', 'default' => 'random', 'choices' => ['random', 'first-white', 'first-black']],
            ['key' => 'fights', 'type' => 'choice', 'default' => 'full', 'choices' => ['full', 'short', 'off']],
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
            throw new InvalidArgumentException('Vechtschaak is voor twee spelers.');
        }
        $settings = $this->normalizeSettings($settings);
        $firstIsWhite = match ($settings['color']) {
            'first-white' => true,
            'first-black' => false,
            default => $rng->int(0, 1) === 0,
        };
        $board = ChessBoard::fromFen(ChessBoard::START);

        return new GameStep([
            'settings' => $settings,
            'players' => $firstIsWhite ? array_values($seatNos) : array_reverse(array_values($seatNos)),
            'fen' => ChessBoard::START,
            'positions' => [$board->position() => 1],
            'moves' => [],
            'captured' => [[], []],
            'offer' => null,
            'offerFrom' => [1, 1],
            'end' => null,
        ], []);
    }

    public function activeSeats(array $state): array
    {
        if ($state['end'] !== null) {
            return [];
        }

        return [$state['players'][$state['offer'] === null ? $this->turn($state) : 1 - $state['offer']]];
    }

    /** @param array<string, mixed> $state */
    private function turn(array $state): int
    {
        return explode(' ', $state['fen'])[1] === 'w' ? 0 : 1;
    }

    public function isFreeMove(array $state, array $move): bool
    {
        return ($move['type'] ?? null) === 'resign';
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        return $this->applyStep($state, $seatNo, $move, $rng, 0)->state;
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        $player = array_search($seatNo, $state['players'], true);
        if ($player === false || $state['end'] !== null) {
            throw new InvalidMove('Je kunt nu niets doen.');
        }
        $type = $move['type'] ?? null;
        if ($type === 'resign') {
            return $this->end([...$state, 'offer' => null], 'resigned', 1 - $player, []);
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        if ($state['offer'] !== null) {
            return $type === 'answerDraw' ? $this->answerDraw($state, $seatNo, $move) : throw new InvalidMove('Antwoord eerst op het remisevoorstel.');
        }

        return match ($type) {
            'move' => $this->move($state, $player, $move),
            'offerDraw' => $this->offerDraw($state, $player),
            default => throw new InvalidMove('Onbekende zet.'),
        };
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private function move(array $state, int $player, array $move): GameStep
    {
        $board = ChessBoard::fromFen($state['fen']);
        $chosen = $this->chosen($board, $move);
        [$from, $to, $promotion] = [ChessBoard::from($chosen), ChessBoard::to($chosen), ChessBoard::promotion($chosen)];
        $piece = ChessBoard::letter($board->squares[$from]);
        $enPassant = $piece === 'p' && $to === $board->enPassant;
        $victim = $enPassant ? 'p' : ($board->squares[$to] === 0 ? null : ChessBoard::letter($board->squares[$to]));
        $board->make($chosen);

        $irreversible = $board->halfMoves === 0;
        $position = $board->position();
        $state['fen'] = $board->toFen();
        $state['positions'] = $irreversible ? [] : $state['positions'];
        $state['positions'][$position] = ($state['positions'][$position] ?? 0) + 1;
        if ($victim !== null) {
            $state['captured'][$player][] = $victim;
        }
        $entry = [
            'piece' => $piece,
            'from' => ChessBoard::name($from),
            'to' => ChessBoard::name($to),
            'captured' => $victim,
            'promotion' => $promotion === 0 ? null : ChessBoard::letter($promotion),
            'check' => $board->inCheck(),
        ];
        $state['moves'][] = $entry;
        $events = [['type' => 'moved', 'seat' => $state['players'][$player], 'enPassant' => $enPassant, ...$entry]];

        if ($board->legalMoves() === []) {
            return $entry['check'] ? $this->end($state, 'checkmate', $player, $events) : $this->end($state, 'stalemate', null, $events);
        }
        $draw = match (true) {
            $board->isInsufficient() => 'insufficient',
            $state['positions'][$position] >= 3 => 'repetition',
            $board->halfMoves >= 100 => 'fifty',
            default => null,
        };

        return $draw === null ? new GameStep($state, $events) : $this->end($state, $draw, null, $events);
    }

    /** @param array<string, mixed> $move */
    private function chosen(ChessBoard $board, array $move): int
    {
        [$from, $to, $promotion] = [$move['from'] ?? null, $move['to'] ?? null, $move['promotion'] ?? null];
        foreach ($board->legalMoves() as $legal) {
            if (ChessBoard::name(ChessBoard::from($legal)) === $from && ChessBoard::name(ChessBoard::to($legal)) === $to
                && ChessBoard::promotion($legal) === ($promotion === null ? 0 : (is_string($promotion) ? self::PROMOTIONS[$promotion] ?? -1 : -1))) {
                return $legal;
            }
        }

        throw new InvalidMove('Dat stuk kan daar niet heen.');
    }

    /** @param array<string, mixed> $state */
    private function canOffer(array $state, int $player): bool
    {
        return $state['end'] === null && $state['offer'] === null && $this->turn($state) === $player
            && count($state['moves']) >= 2 && $this->fullMoves($state) >= $state['offerFrom'][$player];
    }

    /** @param array<string, mixed> $state */
    private function fullMoves(array $state): int
    {
        return (int) explode(' ', $state['fen'])[5];
    }

    /** @param array<string, mixed> $state */
    private function offerDraw(array $state, int $player): GameStep
    {
        if (!$this->canOffer($state, $player)) {
            throw new InvalidMove('Je kunt nu geen remise voorstellen.');
        }
        $state['offer'] = $player;
        $state['offerFrom'][$player] = $this->fullMoves($state) + self::OFFER_PAUSE;

        return new GameStep($state, [['type' => 'drawOffered', 'seat' => $state['players'][$player]]]);
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private function answerDraw(array $state, int $seatNo, array $move): GameStep
    {
        $yes = $move['yes'] ?? null;
        if (!is_bool($yes)) {
            throw new InvalidMove('Antwoord ja of nee.');
        }
        $state['offer'] = null;
        $events = [['type' => 'drawAnswered', 'seat' => $seatNo, 'yes' => $yes]];

        return $yes ? $this->end($state, 'agreed', null, $events) : new GameStep($state, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param int|null $winner index van de winnaar, of null bij remise
     * @param list<array<string, mixed>> $events
     */
    private function end(array $state, string $reason, ?int $winner, array $events): GameStep
    {
        $state['end'] = ['reason' => $reason, 'winner' => $winner === null ? null : $state['players'][$winner]];

        return new GameStep($state, [...$events, ['type' => 'ended', ...$state['end']]]);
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
        $player = array_search($seatNo, $state['players'], true);
        $board = ChessBoard::fromFen($state['fen']);
        $legal = [];
        if ($player !== false && $state['end'] === null && $state['offer'] === null && $this->turn($state) === $player) {
            foreach ($board->legalMoves() as $move) {
                $from = ChessBoard::name(ChessBoard::from($move));
                $to = ChessBoard::name(ChessBoard::to($move));
                if (!in_array($to, $legal[$from] ?? [], true)) {
                    $legal[$from][] = $to;
                }
            }
        }

        return [
            'settings' => $state['settings'],
            'white' => $state['players'][0],
            'black' => $state['players'][1],
            'board' => explode(' ', $state['fen'])[0],
            'turnSeat' => $this->activeSeats($state)[0] ?? null,
            'check' => $board->inCheck(),
            'legal' => (object) $legal,
            'moves' => $state['moves'],
            'captured' => $state['captured'],
            'offerSeat' => $state['offer'] === null ? null : $state['players'][$state['offer']],
            'canOffer' => $player !== false && $this->canOffer($state, $player),
            'end' => $state['end'],
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        return (new ChessBot($this->botBudgetMs))->move($state, $level, $rng);
    }
}
