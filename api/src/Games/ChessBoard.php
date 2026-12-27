<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Een schaakbord dat zetten kan doen en terugnemen. Het kent alle spelregels die uit de stand volgen
 * (zetten, schaak, rokade, en passant, promotie); remise en het verloop van een partij staan in
 * `BattleChess`.
 *
 * Velden zijn getallen in 0x88-vorm: `rij * 16 + kolom`, met a8 = 0 en h1 = 119. Een veld buiten het bord
 * herken je aan `$veld & 0x88`. Stukken: pion 1, paard 2, loper 3, toren 4, dame 5, koning 6; zwart negatief.
 * Een zet is `van | naar << 7 | promotie << 14`.
 */
final class ChessBoard
{
    public const PAWN = 1;
    public const KNIGHT = 2;
    public const BISHOP = 3;
    public const ROOK = 4;
    public const QUEEN = 5;
    public const KING = 6;

    public const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    private const LETTERS = ' pnbrqk';
    private const KNIGHT_STEPS = [-33, -31, -18, -14, 14, 18, 31, 33];
    private const STRAIGHT = [-16, -1, 1, 16];
    private const DIAGONAL = [-17, -15, 15, 17];
    private const ALL_STEPS = [-17, -16, -15, -1, 1, 15, 16, 17];
    /** Rechten: wit kort 1, wit lang 2, zwart kort 4, zwart lang 8. */
    private const RIGHTS = [0 => 8, 4 => 12, 7 => 4, 112 => 2, 116 => 3, 119 => 1];

    /** @var array<int, int> veld naar stuk; 0 is leeg */
    public array $squares = [];
    /** 1 als wit aan zet is, -1 voor zwart. */
    public int $turn = 1;
    public int $castling = 0;
    /** Het veld waar en passant geslagen kan worden, of -1. */
    public int $enPassant = -1;
    /** Halve zetten sinds de laatste slag of pionzet. */
    public int $halfMoves = 0;
    public int $fullMoves = 1;
    /** @var array<int, int> veld van de koning per kleur (1 en -1) */
    private array $kings = [1 => 116, -1 => 4];
    /** @var list<array{int, int, int, int, int}> */
    private array $undo = [];

    public static function fromFen(string $fen): self
    {
        $parts = explode(' ', $fen);
        if (count($parts) !== 6) {
            throw new InvalidArgumentException('Ongeldige stand.');
        }
        $board = new self();
        foreach (explode('/', $parts[0]) as $row => $line) {
            $column = 0;
            foreach (str_split($line) as $char) {
                if (ctype_digit($char)) {
                    for ($i = (int) $char; $i > 0; $i--) {
                        $board->squares[$row * 16 + $column++] = 0;
                    }
                    continue;
                }
                $piece = (int) strpos(self::LETTERS, strtolower($char)) * (ctype_upper($char) ? 1 : -1);
                $board->squares[$row * 16 + $column] = $piece;
                if (abs($piece) === self::KING) {
                    $board->kings[$piece > 0 ? 1 : -1] = $row * 16 + $column;
                }
                $column++;
            }
        }
        $board->turn = $parts[1] === 'w' ? 1 : -1;
        foreach (['K' => 1, 'Q' => 2, 'k' => 4, 'q' => 8] as $char => $right) {
            $board->castling |= str_contains($parts[2], $char) ? $right : 0;
        }
        $board->enPassant = $parts[3] === '-' ? -1 : self::square($parts[3]);
        $board->halfMoves = (int) $parts[4];
        $board->fullMoves = (int) $parts[5];

        return $board;
    }

    public function toFen(): string
    {
        return $this->position() . " {$this->halfMoves} {$this->fullMoves}";
    }

    /** De stand zonder tellers, om herhaling te herkennen. En passant telt alleen als het echt kan. */
    public function position(): string
    {
        $rows = [];
        for ($row = 0; $row < 8; $row++) {
            $line = '';
            for ($column = 0; $column < 8; $column++) {
                $piece = $this->squares[$row * 16 + $column];
                $line .= $piece === 0 ? '1' : ($piece > 0 ? strtoupper(self::LETTERS[$piece]) : self::LETTERS[-$piece]);
            }
            $rows[] = preg_replace_callback('/1+/', static fn (array $match): string => (string) strlen($match[0]), $line);
        }
        $castling = '';
        foreach (['K' => 1, 'Q' => 2, 'k' => 4, 'q' => 8] as $char => $right) {
            $castling .= ($this->castling & $right) !== 0 ? $char : '';
        }

        return implode('/', $rows) . ($this->turn === 1 ? ' w ' : ' b ') . ($castling === '' ? '-' : $castling)
            . ' ' . ($this->canTakeEnPassant() ? self::name($this->enPassant) : '-');
    }

    private function canTakeEnPassant(): bool
    {
        if ($this->enPassant < 0) {
            return false;
        }
        foreach ($this->legalMoves() as $move) {
            if (self::to($move) === $this->enPassant && abs($this->squares[self::from($move)]) === self::PAWN) {
                return true;
            }
        }

        return false;
    }

    public static function square(string $name): int
    {
        if (preg_match('/^[a-h][1-8]$/', $name) !== 1) {
            throw new InvalidArgumentException("Onbekend veld: {$name}");
        }

        return (8 - (int) $name[1]) * 16 + ord($name[0]) - 97;
    }

    public static function name(int $square): string
    {
        return chr(97 + ($square & 7)) . (8 - ($square >> 4));
    }

    public static function from(int $move): int
    {
        return $move & 127;
    }

    public static function to(int $move): int
    {
        return ($move >> 7) & 127;
    }

    public static function promotion(int $move): int
    {
        return $move >> 14;
    }

    /** Een stuk als letter: p, n, b, r, q of k. */
    public static function letter(int $piece): string
    {
        return self::LETTERS[abs($piece)];
    }

    /** Alle zetten volgens de loop van de stukken; de eigen koning kan daarna schaak staan.
     *
     * @return list<int>
     */
    public function pseudoMoves(bool $capturesOnly = false): array
    {
        $moves = [];
        $squares = $this->squares;
        $turn = $this->turn;
        foreach ($squares as $from => $piece) {
            if ($piece * $turn <= 0) {
                continue;
            }
            $kind = $piece * $turn;
            if ($kind === self::PAWN) {
                $forward = -16 * $turn;
                $last = $turn === 1 ? 0 : 7;
                $to = $from + $forward;
                $promotes = ($to >> 4) === $last;
                if ($squares[$to] === 0 && (!$capturesOnly || $promotes)) {
                    $this->addPawn($moves, $from, $to, $promotes);
                    if (!$capturesOnly && ($from >> 4) === ($turn === 1 ? 6 : 1) && $squares[$to + $forward] === 0) {
                        $moves[] = $from | ($to + $forward) << 7;
                    }
                }
                foreach ([$to - 1, $to + 1] as $target) {
                    if (($target & 0x88) === 0 && ($squares[$target] * $turn < 0 || $target === $this->enPassant)) {
                        $this->addPawn($moves, $from, $target, $promotes);
                    }
                }
                continue;
            }
            $steps = match ($kind) {
                self::KNIGHT => self::KNIGHT_STEPS,
                self::BISHOP => self::DIAGONAL,
                self::ROOK => self::STRAIGHT,
                default => self::ALL_STEPS,
            };
            $slides = $kind >= self::BISHOP && $kind <= self::QUEEN;
            foreach ($steps as $step) {
                for ($to = $from + $step; ($to & 0x88) === 0; $to += $step) {
                    $target = $squares[$to];
                    if ($target * $turn > 0) {
                        break;
                    }
                    if ($target !== 0) {
                        $moves[] = $from | $to << 7;
                        break;
                    }
                    if (!$capturesOnly) {
                        $moves[] = $from | $to << 7;
                    }
                    if (!$slides) {
                        break;
                    }
                }
            }
            if ($kind === self::KING && !$capturesOnly && $this->castling !== 0) {
                $this->addCastling($moves, $from);
            }
        }

        return $moves;
    }

    /** @param list<int> $moves */
    private function addPawn(array &$moves, int $from, int $to, bool $promotes): void
    {
        $move = $from | $to << 7;
        if (!$promotes) {
            $moves[] = $move;

            return;
        }
        array_push($moves, $move | self::QUEEN << 14, $move | self::KNIGHT << 14, $move | self::ROOK << 14, $move | self::BISHOP << 14);
    }

    /**
     * Rokade: koning en toren zijn nooit verzet, het pad is vrij en de koning staat nergens schaak.
     *
     * @param list<int> $moves
     */
    private function addCastling(array &$moves, int $king): void
    {
        $short = $this->turn === 1 ? 1 : 4;
        $enemy = -$this->turn;
        if (($this->castling & ($short | $short << 1)) === 0 || $this->isAttacked($king, $enemy)) {
            return;
        }
        if (($this->castling & $short) !== 0 && $this->squares[$king + 1] === 0 && $this->squares[$king + 2] === 0
            && !$this->isAttacked($king + 1, $enemy)) {
            $moves[] = $king | ($king + 2) << 7;
        }
        if (($this->castling & $short << 1) !== 0 && $this->squares[$king - 1] === 0 && $this->squares[$king - 2] === 0
            && $this->squares[$king - 3] === 0 && !$this->isAttacked($king - 1, $enemy)) {
            $moves[] = $king | ($king - 2) << 7;
        }
    }

    /** Valt deze kleur (1 of -1) dit veld aan? */
    public function isAttacked(int $square, int $by): bool
    {
        $squares = $this->squares;
        foreach ([$square + 16 * $by - 1, $square + 16 * $by + 1] as $from) {
            if (($from & 0x88) === 0 && $squares[$from] === $by) {
                return true;
            }
        }
        $knight = self::KNIGHT * $by;
        foreach (self::KNIGHT_STEPS as $step) {
            $from = $square + $step;
            if (($from & 0x88) === 0 && $squares[$from] === $knight) {
                return true;
            }
        }
        $king = self::KING * $by;
        $queen = self::QUEEN * $by;
        foreach ([[self::STRAIGHT, self::ROOK * $by], [self::DIAGONAL, self::BISHOP * $by]] as [$steps, $slider]) {
            foreach ($steps as $step) {
                $from = $square + $step;
                if (($from & 0x88) === 0 && $squares[$from] === $king) {
                    return true;
                }
                for (; ($from & 0x88) === 0; $from += $step) {
                    $piece = $squares[$from];
                    if ($piece !== 0) {
                        if ($piece === $slider || $piece === $queen) {
                            return true;
                        }
                        break;
                    }
                }
            }
        }

        return false;
    }

    public function inCheck(): bool
    {
        return $this->isAttacked($this->kings[$this->turn], -$this->turn);
    }

    /** Doet een zet. Geeft false (en neemt hem terug) als de eigen koning dan schaak staat. */
    public function make(int $move): bool
    {
        $from = $move & 127;
        $to = ($move >> 7) & 127;
        $promotion = $move >> 14;
        $turn = $this->turn;
        $piece = $this->squares[$from];
        $captured = $this->squares[$to];
        $this->undo[] = [$move, $captured, $this->castling, $this->enPassant, $this->halfMoves];

        $this->squares[$from] = 0;
        $this->squares[$to] = $promotion === 0 ? $piece : $promotion * $turn;
        $kind = $piece * $turn;
        if ($kind === self::PAWN) {
            if ($to === $this->enPassant) {
                $this->squares[$to + 16 * $turn] = 0;
            }
            $this->enPassant = abs($to - $from) === 32 ? ($from + $to) >> 1 : -1;
            $this->halfMoves = 0;
        } else {
            $this->enPassant = -1;
            $this->halfMoves = $captured === 0 ? $this->halfMoves + 1 : 0;
            if ($kind === self::KING) {
                $this->kings[$turn] = $to;
                if ($to - $from === 2) {
                    $this->squares[$from + 1] = $this->squares[$from + 3];
                    $this->squares[$from + 3] = 0;
                } elseif ($from - $to === 2) {
                    $this->squares[$from - 1] = $this->squares[$from - 4];
                    $this->squares[$from - 4] = 0;
                }
            }
        }
        if ($this->castling !== 0) {
            $this->castling &= ~((self::RIGHTS[$from] ?? 0) | (self::RIGHTS[$to] ?? 0));
        }
        if ($turn === -1) {
            $this->fullMoves++;
        }
        $this->turn = -$turn;
        if ($this->isAttacked($this->kings[$turn], -$turn)) {
            $this->unmake();

            return false;
        }

        return true;
    }

    public function unmake(): void
    {
        [$move, $captured, $this->castling, $this->enPassant, $this->halfMoves] = array_pop($this->undo);
        $from = $move & 127;
        $to = ($move >> 7) & 127;
        $turn = $this->turn = -$this->turn;
        if ($turn === -1) {
            $this->fullMoves--;
        }
        $piece = $move >> 14 === 0 ? $this->squares[$to] : $turn;
        $this->squares[$from] = $piece;
        $this->squares[$to] = $captured;
        if ($piece === $turn && $to === $this->enPassant) {
            $this->squares[$to + 16 * $turn] = -$turn;
        } elseif ($piece === self::KING * $turn) {
            $this->kings[$turn] = $from;
            if ($to - $from === 2) {
                $this->squares[$from + 3] = $this->squares[$from + 1];
                $this->squares[$from + 1] = 0;
            } elseif ($from - $to === 2) {
                $this->squares[$from - 4] = $this->squares[$from - 1];
                $this->squares[$from - 1] = 0;
            }
        }
    }

    /** @return list<int> */
    public function legalMoves(): array
    {
        $legal = [];
        foreach ($this->pseudoMoves() as $move) {
            if ($this->make($move)) {
                $this->unmake();
                $legal[] = $move;
            }
        }

        return $legal;
    }

    /** Kan geen van beide kleuren nog mat zetten? Kale koningen, een licht stuk, of alleen lopers op een kleur. */
    public function isInsufficient(): bool
    {
        $knights = 0;
        $bishops = [];
        foreach ($this->squares as $square => $piece) {
            switch (abs($piece)) {
                case 0:
                case self::KING:
                    break;
                case self::KNIGHT:
                    $knights++;
                    break;
                case self::BISHOP:
                    $bishops[(($square >> 4) + $square) & 1] = true;
                    break;
                default:
                    return false;
            }
        }

        return $knights === 0 ? count($bishops) <= 1 : $knights === 1 && $bishops === [];
    }
}
