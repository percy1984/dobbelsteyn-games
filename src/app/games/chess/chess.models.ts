/** Bouwstenen voor de schaakgames: stukken, kleuren en velden. */

export type PieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface PlacedPiece {
  /** Blijft gelijk terwijl het stuk beweegt, zodat het scherm het kan laten schuiven. */
  readonly id: string;
  readonly kind: PieceKind;
  readonly color: PieceColor;
  /** Het veld, bijvoorbeeld `e4`. */
  readonly square: string;
}

const FILES = 'abcdefgh';

/** Alle velden van linksboven naar rechtsonder, gezien door wit of zwart. */
export function boardSquares(side: PieceColor): readonly string[] {
  const squares = [...'87654321'].flatMap((rank) => [...FILES].map((file) => file + rank));
  return side === 'w' ? squares : squares.reverse();
}

/** Kolom en rij (0 tot en met 7) van een veld op het scherm. */
export function squarePosition(square: string, side: PieceColor): { column: number; row: number } {
  const column = FILES.indexOf(square[0]);
  const row = 8 - Number(square[1]);
  return side === 'w' ? { column, row } : { column: 7 - column, row: 7 - row };
}

/** De stukken uit het eerste deel van een FEN-stand. */
export function parseBoard(board: string): readonly PlacedPiece[] {
  return board.split('/').flatMap((line, row) => {
    const pieces: PlacedPiece[] = [];
    let column = 0;
    for (const char of line) {
      if (/\d/.test(char)) {
        column += Number(char);
        continue;
      }
      const square = `${FILES[column++]}${8 - row}`;
      const kind = char.toLowerCase() as PieceKind;
      pieces.push({ id: square, kind, color: char === kind ? 'b' : 'w', square });
    }
    return pieces;
  });
}
