import { PieceColor, PieceKind } from '../chess/chess.models';

/** De baan van een stuk, zoals `LiveBoard::tracks()` op de server hem voorspelt. Tijden zijn speltijd in ms. */
export interface Track {
  readonly id: number;
  readonly color: PieceColor;
  readonly kind: PieceKind;
  /** Waar het stuk stilstaat of vertrok. */
  readonly square: string;
  readonly moved: boolean;
  /** Tijd, kolom en rij (vanaf a1), oplopend in tijd; leeg als het stuk stilstaat. */
  readonly frames: readonly (readonly [number, number, number])[];
  readonly readyFrom: number;
  readonly readyAt: number;
  readonly goneAt: number | null;
  readonly queenAt: number | null;
}

/** Een stuk op een bepaald moment. */
export interface Standing {
  readonly id: number;
  readonly color: PieceColor;
  readonly kind: PieceKind;
  readonly moved: boolean;
  /** Het veld waar het stuk op staat; null voor een paard in de lucht. */
  readonly square: string | null;
  readonly moving: boolean;
  /** Stilstaan en uitgewacht: klaar voor een opdracht. */
  readonly ready: boolean;
}

export const squareName = (column: number, row: number): string =>
  `${'abcdefgh'[column]}${row + 1}`;
const columnOf = (square: string): number => square.charCodeAt(0) - 97;
const rowOf = (square: string): number => Number(square[1]) - 1;

/** Kolom en rij (met breuken) van een stuk op dit moment. */
export function positionAt(track: Track, time: number): readonly [number, number] {
  const { frames } = track;
  const next = frames.findIndex((frame) => frame[0] > time);
  if (frames.length === 0) {
    return [columnOf(track.square), rowOf(track.square)];
  }
  if (next <= 0) {
    const [, column, row] = next === 0 ? frames[0] : frames[frames.length - 1];
    return [column, row];
  }
  const [start, x, y] = frames[next - 1];
  const [end, toX, toY] = frames[next];
  const done = (time - start) / (end - start);
  return [x + (toX - x) * done, y + (toY - y) * done];
}

/** Welk deel van de sprong of schuif al gedaan is, van 0 tot 1; null als het stuk stilstaat. */
export function progressAt(track: Track, time: number): number | null {
  const start = track.frames[0]?.[0];
  const end = track.frames.at(-1)?.[0];
  return start === undefined || end === undefined || time >= end
    ? null
    : Math.max(0, (time - start) / (end - start));
}

/** Welk deel van de wachttijd voorbij is; 1 als het stuk klaar is. */
export function restAt(track: Track, time: number): number {
  return time < track.readyFrom || track.readyAt <= track.readyFrom
    ? 1
    : Math.min(1, (time - track.readyFrom) / (track.readyAt - track.readyFrom));
}

/** De stukken die er op dit moment zijn. */
export function standingAt(tracks: readonly Track[], time: number): readonly Standing[] {
  return tracks
    .filter((track) => track.goneAt === null || time < track.goneAt)
    .map((track) => {
      const moving = progressAt(track, time) !== null;
      const [column, row] = positionAt(track, time);
      return {
        id: track.id,
        color: track.color,
        kind: track.queenAt !== null && time >= track.queenAt ? 'q' : track.kind,
        moved: track.moved,
        square:
          moving && track.kind === 'n' ? null : squareName(Math.round(column), Math.round(row)),
        moving,
        ready: !moving && time >= track.readyAt,
      };
    });
}

const STRAIGHT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const JUMPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

/**
 * Waar een stilstaand stuk heen mag, om op het bord te tonen. Alleen hoe het beweegt telt, dus door
 * andere stukken heen mag. De server controleert het zelf nog eens (`LiveBoard::targets()`).
 */
export function targetsOf(piece: Standing, pieces: readonly Standing[]): readonly string[] {
  if (piece.square === null || piece.moving) {
    return [];
  }
  const column = columnOf(piece.square);
  const row = rowOf(piece.square);
  const slide = (directions: readonly number[][], max: number): string[] =>
    directions.flatMap(([dx, dy]) =>
      Array.from({ length: max }, (_, i) => [column + dx * (i + 1), row + dy * (i + 1)])
        .filter(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8)
        .map(([x, y]) => squareName(x, y)),
    );
  switch (piece.kind) {
    case 'n':
      return slide(JUMPS, 1);
    case 'b':
      return slide(DIAGONAL, 7);
    case 'r':
      return slide(STRAIGHT, 7);
    case 'q':
      return slide([...STRAIGHT, ...DIAGONAL], 7);
    case 'k':
      return [
        ...slide([...STRAIGHT, ...DIAGONAL], 1),
        ...[-1, 1]
          .filter((side) => canCastle(piece, pieces, side))
          .map((side) => squareName(column + 2 * side, row)),
      ];
    case 'p': {
      const forward = piece.color === 'w' ? 1 : -1;
      const enemies = pieces.filter((other) => other.color !== piece.color);
      return [
        ...slide([[0, forward]], piece.moved ? 1 : 2),
        ...slide(
          [
            [-1, forward],
            [1, forward],
          ],
          1,
        ).filter((square) => enemies.some((enemy) => enemy.square === square)),
      ];
    }
  }
}

function canCastle(king: Standing, pieces: readonly Standing[], side: number): boolean {
  if (king.moved || !king.ready || king.square === null) {
    return false;
  }
  const column = columnOf(king.square);
  const corner = side === 1 ? 7 : 0;
  const rank = pieces.filter((piece) => piece.square?.[1] === king.square![1]);
  const rook = rank.find((piece) => columnOf(piece.square!) === corner);
  return (
    rook?.kind === 'r' &&
    rook.color === king.color &&
    !rook.moved &&
    rook.ready &&
    !rank.some((piece) => {
      const at = columnOf(piece.square!);
      return at > Math.min(column, corner) && at < Math.max(column, corner);
    })
  );
}
