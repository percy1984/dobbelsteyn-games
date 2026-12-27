/** De rollen van Hofpost, met dezelfde namen als `CourtMail::CARDS` op de server. */
export type CourtCard =
  | 'spy'
  | 'guard'
  | 'priest'
  | 'baron'
  | 'handmaid'
  | 'prince'
  | 'chancellor'
  | 'king'
  | 'countess'
  | 'princess';

export type Edition = '16-cards' | '21-cards';

interface CardInfo {
  readonly id: CourtCard;
  readonly value: number;
  readonly count: number;
}

const CARDS: Readonly<Record<Edition, readonly CardInfo[]>> = {
  '16-cards': [
    { id: 'guard', value: 1, count: 5 },
    { id: 'priest', value: 2, count: 2 },
    { id: 'baron', value: 3, count: 2 },
    { id: 'handmaid', value: 4, count: 2 },
    { id: 'prince', value: 5, count: 2 },
    { id: 'king', value: 6, count: 1 },
    { id: 'countess', value: 7, count: 1 },
    { id: 'princess', value: 8, count: 1 },
  ],
  '21-cards': [
    { id: 'spy', value: 0, count: 2 },
    { id: 'guard', value: 1, count: 6 },
    { id: 'priest', value: 2, count: 2 },
    { id: 'baron', value: 3, count: 2 },
    { id: 'handmaid', value: 4, count: 2 },
    { id: 'prince', value: 5, count: 2 },
    { id: 'chancellor', value: 6, count: 2 },
    { id: 'king', value: 7, count: 1 },
    { id: 'countess', value: 8, count: 1 },
    { id: 'princess', value: 9, count: 1 },
  ],
};

/** Alle kaarten van een uitgave, van laag naar hoog. */
export function cardsOf(edition: Edition): readonly CardInfo[] {
  return CARDS[edition];
}

export function valueOf(edition: Edition, card: CourtCard): number {
  return CARDS[edition].find((info) => info.id === card)?.value ?? 0;
}
