<?php

declare(strict_types=1);

namespace Dg\Games;

use Dg\Games\Search\SearchTimeout;

/**
 * Zoekt een schaakzet: alpha-beta, steeds een halve zet dieper, en aan het eind nog alle slagen uitspelen
 * zodat de zoeker niet midden in een ruil stopt. De gedeelde `AlphaBeta` maakt per zet een nieuwe
 * stelling; dat is voor schaken te traag en kent dat uitspelen niet.
 */
final class ChessSearch
{
    public const MATE = 100_000;
    private const VALUES = [0, 100, 320, 330, 500, 900, 0];
    private const NODES_PER_CLOCK_CHECK = 256;
    /** Tot hoeveel halve zetten diep de zoeker schaak doorrekent. */
    private const MAX_CHECKS = 16;

    /**
     * Waarde van een veld voor wit, van a8 naar h1. Eenvoudige tabellen: pionnen naar voren, stukken naar
     * het midden, koning veilig in de hoek (of naar het midden in het eindspel).
     */
    private const PAWN = [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0];
    private const KNIGHT = [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50];
    private const BISHOP = [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20];
    private const ROOK = [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0];
    private const QUEEN = [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20];
    private const KING = [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20];
    private const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];

    /** @var array<int, array<int, int>>|null stuk naar veld naar waarde, voor wit; 7 is de koning in het eindspel */
    private static ?array $tables = null;

    private int $nodes = 0;
    private float $deadline = INF;
    /** @var array<int, array{int, int}> twee stille zetten per diepte die eerder een afkapping gaven */
    private array $killers = [];
    /** @var array<int, int> */
    private array $history = [];
    /** @var array<string, true> stellingen die al eerder op het bord stonden */
    private array $seen = [];

    /** @param (\Closure(): float)|null $clock tijd in milliseconden, voor tests */
    public function __construct(private readonly ChessBoard $board, private readonly ?\Closure $clock = null)
    {
        self::$tables ??= self::tables();
    }

    /** @return array<int, array<int, int>> */
    private static function tables(): array
    {
        $tables = [];
        foreach ([1 => self::PAWN, self::KNIGHT, self::BISHOP, self::ROOK, self::QUEEN, self::KING, self::KING_END] as $piece => $bonus) {
            foreach ($bonus as $i => $value) {
                $tables[$piece][($i >> 3) * 16 + ($i & 7)] = $value + self::VALUES[min($piece, 6)];
            }
        }

        return $tables;
    }

    private function now(): float
    {
        return $this->clock === null ? hrtime(true) / 1e6 : ($this->clock)();
    }

    /**
     * De waarde van alle geldige zetten, beste eerst. Zetten binnen `$margin` van de beste krijgen hun
     * echte waarde, zodat een bot daaruit kan kiezen; de rest hooguit de grens.
     *
     * @param list<string> $seen eerdere stellingen (zie `ChessBoard::position()`)
     * @return array{moves: list<array{int, int}>, depth: int}
     */
    public function search(int $maxDepth, float $budgetMs, bool $quiet, array $seen, Rng $rng, int $margin = 0): array
    {
        $this->seen = array_fill_keys($seen, true);
        $deadline = $this->now() + $budgetMs;
        $scored = array_map(static fn (int $move): array => [$move, 0], $rng->shuffle($this->board->legalMoves()));
        $repeats = [];
        foreach ($scored as [$move]) {
            $this->board->make($move);
            $repeats[$move] = isset($this->seen[$this->board->position()]);
            $this->board->unmake();
        }
        $done = 0;
        for ($depth = 1; $depth <= $maxDepth; $depth++) {
            $this->deadline = $depth === 1 ? INF : $deadline;
            $this->nodes = 0;
            $best = -self::MATE * 2;
            $next = [];
            try {
                foreach ($scored as [$move]) {
                    $this->board->make($move);
                    try {
                        $score = $repeats[$move] ? 0 : -$this->value($depth - 1, -self::MATE * 2, -($best - $margin), 1, $quiet);
                    } finally {
                        $this->board->unmake();
                    }
                    $best = max($best, $score);
                    $next[] = [$move, $score];
                }
            } catch (SearchTimeout) {
                break;
            }
            usort($next, static fn (array $a, array $b): int => $b[1] <=> $a[1]);
            $scored = $next;
            $done = $depth;
            if (abs($best) > self::MATE - 100 || $this->now() >= $deadline || count($scored) === 1) {
                break;
            }
        }

        return ['moves' => $scored, 'depth' => $done];
    }

    private function value(int $depth, int $alpha, int $beta, int $ply, bool $quiet): int
    {
        if ($depth <= 0 && $ply < self::MAX_CHECKS && $this->board->inCheck()) {
            // Niet stoppen terwijl de koning schaak staat: het kan mat zijn.
            $depth = 1;
        }
        if ($depth <= 0) {
            return $quiet ? $this->quiet($alpha, $beta) : $this->evaluate();
        }
        $this->tick();
        $board = $this->board;
        if ($board->halfMoves >= 100 && ($board->legalMoves() !== [] || !$board->inCheck())) {
            return 0;
        }
        $killers = $this->killers[$ply] ?? [0, 0];
        $legal = false;
        foreach ($this->ordered($board->pseudoMoves(), $killers) as $move) {
            $capture = $board->squares[($move >> 7) & 127] !== 0;
            if (!$board->make($move)) {
                continue;
            }
            $legal = true;
            try {
                $score = -$this->value($depth - 1, -$beta, -$alpha, $ply + 1, $quiet);
            } finally {
                $board->unmake();
            }
            if ($score > $alpha) {
                $alpha = $score;
                if ($alpha >= $beta) {
                    if (!$capture) {
                        if ($killers[0] !== $move) {
                            $this->killers[$ply] = [$move, $killers[0]];
                        }
                        $this->history[$move] = ($this->history[$move] ?? 0) + $depth * $depth;
                    }

                    return $beta;
                }
            }
        }
        if (!$legal) {
            // Mat (liever snel geven en laat krijgen) of pat.
            return $board->inCheck() ? $ply - self::MATE : 0;
        }

        return $alpha;
    }

    /** Speelt slagen en promoties uit tot het rustig is; niet slaan mag altijd. */
    private function quiet(int $alpha, int $beta): int
    {
        $this->tick();
        $score = $this->evaluate();
        if ($score >= $beta) {
            return $beta;
        }
        $alpha = max($alpha, $score);
        foreach ($this->ordered($this->board->pseudoMoves(true), [0, 0]) as $move) {
            // Een slag die zelfs met winst niet in de buurt komt, slaan we over.
            $gain = self::VALUES[abs($this->board->squares[($move >> 7) & 127])] + 200 + ($move >> 14 === 0 ? 0 : 800);
            if ($score + $gain <= $alpha || !$this->board->make($move)) {
                continue;
            }
            try {
                $value = -$this->quiet(-$beta, -$alpha);
            } finally {
                $this->board->unmake();
            }
            if ($value >= $beta) {
                return $beta;
            }
            $alpha = max($alpha, $value);
        }

        return $alpha;
    }

    private function tick(): void
    {
        if (++$this->nodes % self::NODES_PER_CLOCK_CHECK === 0 && $this->now() >= $this->deadline) {
            throw new SearchTimeout();
        }
    }

    /**
     * Kansrijke zetten eerst: grote stukken slaan met kleine, daarna zetten die eerder goed waren.
     *
     * @param list<int> $moves
     * @param array{int, int} $killers
     * @return list<int>
     */
    private function ordered(array $moves, array $killers): array
    {
        $squares = $this->board->squares;
        $scores = [];
        foreach ($moves as $move) {
            $victim = $squares[($move >> 7) & 127];
            $scores[] = match (true) {
                $victim !== 0 => 1_000_000 + 10 * self::VALUES[abs($victim)] - abs($squares[$move & 127]),
                $move >> 14 !== 0 => 900_000 + ($move >> 14),
                $move === $killers[0] || $move === $killers[1] => 800_000,
                default => min($this->history[$move] ?? 0, 700_000),
            };
        }
        arsort($scores);
        $ordered = [];
        foreach ($scores as $i => $_) {
            $ordered[] = $moves[$i];
        }

        return $ordered;
    }

    /** De waarde van de stand voor wie aan zet is, in honderdsten van een pion. */
    public function evaluate(): int
    {
        $tables = self::$tables;
        $score = 0;
        $pieces = 0;
        $kings = [];
        foreach ($this->board->squares as $square => $piece) {
            if ($piece === 0) {
                continue;
            }
            if ($piece === 6 || $piece === -6) {
                $kings[$piece] = $square;
            } elseif ($piece > 0) {
                $score += $tables[$piece][$square];
                $pieces += $piece > 1 ? $piece : 0;
            } else {
                // Voor zwart hetzelfde veld, gespiegeld.
                $score -= $tables[-$piece][$square ^ 112];
                $pieces -= $piece < -1 ? $piece : 0;
            }
        }
        $king = $tables[$pieces <= 12 ? 7 : 6];
        $score += $king[$kings[6]] - $king[$kings[-6] ^ 112];
        if ($pieces <= 12 && abs($score) > 300) {
            // Gewonnen eindspel: drijf de andere koning naar de rand en kom met je eigen koning dichterbij.
            $loser = $kings[$score > 0 ? -6 : 6];
            $winner = $kings[$score > 0 ? 6 : -6];
            $edge = max(3 - ($loser >> 4), ($loser >> 4) - 4) + max(3 - ($loser & 7), ($loser & 7) - 4);
            $near = 14 - abs(($loser >> 4) - ($winner >> 4)) - abs(($loser & 7) - ($winner & 7));
            $score += ($score > 0 ? 1 : -1) * (10 * $edge + 4 * $near);
        }

        return $score * $this->board->turn;
    }
}
