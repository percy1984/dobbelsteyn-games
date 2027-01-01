/** De regels van Canasta die het scherm nodig heeft. De server controleert elke zet (`CanastaRules`). */

export const JOKER = 'XX';
const CANASTA = 7;
const MAX_WILD = 3;
const RANK_ORDER = '3456789TJQKA';

export interface MeldGroup {
  readonly rank: string;
  readonly cards: readonly string[];
}

export const isWild = (card: string): boolean => card === JOKER || card[1] === '2';
export const isRedThree = (card: string): boolean => card === 'H3' || card === 'D3';

function value(card: string): number {
  if (card === JOKER) {
    return 50;
  }
  return 'A2'.includes(card[1]) ? 20 : '89TJQK'.includes(card[1]) ? 10 : 5;
}

export const valueOf = (cards: readonly string[]): number =>
  cards.reduce((sum, card) => sum + value(card), 0);

export const wildCount = (cards: readonly string[]): number => cards.filter(isWild).length;

/**
 * Minstens drie kaarten, met meer echte dan wilde en hooguit drie wilde; zwarte drieën zonder wilde. Na
 * het schudden (`plainThrees`) zijn drieën gewone kaarten.
 */
export function isMeld(rank: string, cards: readonly string[], plainThrees = false): boolean {
  const wild = wildCount(cards);
  const natural = cards.length - wild;
  if (
    cards.some((card) => !isWild(card) && (card[1] !== rank || (!plainThrees && isRedThree(card))))
  ) {
    return false;
  }
  return rank === '3' && !plainThrees
    ? wild === 0 && natural >= 3
    : natural > wild && wild <= MAX_WILD && cards.length >= 3;
}

/** Een canasta zonder wilde kaarten, met wilde kaarten, of (nog) geen canasta. */
export function canastaKind(cards: readonly string[]): 'natural' | 'mixed' | null {
  return cards.length < CANASTA ? null : wildCount(cards) === 0 ? 'natural' : 'mixed';
}

/** Voegt groepen toe aan combinaties; een rang die er al is, groeit. */
export function mergeGroups(
  melds: readonly MeldGroup[],
  groups: readonly MeldGroup[],
): readonly MeldGroup[] {
  const merged = new Map(melds.map((meld) => [meld.rank, meld.cards]));
  for (const { rank, cards } of groups) {
    merged.set(rank, [...(merged.get(rank) ?? []), ...cards]);
  }
  return [...merged].map(([rank, cards]) => ({ rank, cards }));
}

/** De hand zonder deze kaarten; dubbele kaarten gaan er één voor één uit. */
export function without(hand: readonly string[], cards: readonly string[]): string[] {
  const rest = [...hand];
  for (const card of cards) {
    const index = rest.indexOf(card);
    if (index >= 0) {
      rest.splice(index, 1);
    }
  }
  return rest;
}

/** Combinaties op volgorde van rang: drie, vier, tot en met aas. */
export const sortMelds = <T extends { readonly rank: string }>(melds: readonly T[]): T[] =>
  [...melds].sort((a, b) => RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank));
