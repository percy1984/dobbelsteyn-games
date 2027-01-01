import { Row } from '../guide.models';

/**
 * Een bordje van vijf bij vijf, regel voor regel zoals in FEN: hoofdletters zijn wit, een punt is leeg.
 * `marks` zegt per veld (geteld vanaf 0) of je het kunt aantikken (`>`) of dat het oplicht (`*`).
 */
export function chessRows(
  lines: string,
  marks: Readonly<Record<number, '>' | '*'>> = {},
): readonly Row[] {
  const items = [...lines.replaceAll('/', '')].map((char, index) => {
    const piece =
      char === '.' ? '' : (char === char.toUpperCase() ? 'w' : 'b') + char.toLowerCase();
    return `${marks[index] ?? ''}piece:${piece}`;
  });
  return [{ look: 'chess', cols: 5, items }];
}
