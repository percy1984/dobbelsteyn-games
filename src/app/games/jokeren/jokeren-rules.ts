/** De regels van Jokeren die het scherm nodig heeft. De server controleert elke zet (`JokerMelds`). */

export const JOKER = 'XX';
/** De rang op elke plek van een straatje; plek 1 is de lage aas, 14 de hoge. */
const LADDER = ' A23456789TJQKA';
const SUIT_ORDER = 'SHCD';
const RANK_ORDER = '23456789TJQKA';

export interface Meld {
  readonly type: 'set' | 'run';
  readonly cards: readonly string[];
  /** Alleen bij een straatje. */
  readonly suit?: string;
  readonly start?: number;
}

/** Een combinatie op tafel, met wie hem legde. */
export interface LaidMeld extends Meld {
  readonly id: number;
  readonly seat: number;
}

export type Requirement = 'suit40' | 'any40' | 'any30' | 'free' | 'run4' | 'run5' | 'all';

const ladderValue = (position: number): number => (position === 14 ? 11 : Math.min(position, 10));
const naturalsOf = (cards: readonly string[]): string[] => cards.filter((card) => card !== JOKER);
const handValue = (card: string): number =>
  card[1] === 'A' ? 11 : 'TJQK'.includes(card[1]) ? 10 : Number(card[1]);

/** Wat een combinatie waard is bij het op tafel komen; een joker telt als de kaart waar hij voor staat. */
export function pointsOf(meld: Meld): number {
  return meld.type === 'set'
    ? meld.cards.length * handValue(naturalsOf(meld.cards)[0])
    : meld.cards.reduce((sum, _, index) => sum + ladderValue((meld.start ?? 1) + index), 0);
}

/** Voor welke kaart een joker in een straatje ligt, bijvoorbeeld `H6`. */
export const standsFor = (meld: Meld, index: number): string | null =>
  meld.type === 'run' && meld.cards[index] === JOKER
    ? `${meld.suit}${LADDER[(meld.start ?? 1) + index]}`
    : null;

function makeSet(cards: readonly string[]): Meld | null {
  const naturals = naturalsOf(cards);
  return cards.length >= 3 &&
    cards.length <= 4 &&
    naturals.length > cards.length - naturals.length &&
    naturals.every((card) => card[1] === naturals[0][1]) &&
    new Set(naturals).size === naturals.length
    ? { type: 'set', cards }
    : null;
}

/** Wat er al ligt blijft liggen; jokers vullen eerst gaten en komen daarna aan de hoge kant. */
function makeRun(
  suit: string,
  fixed: ReadonlyMap<number, string>,
  cards: readonly string[],
): Meld | null {
  const naturals = naturalsOf(cards);
  const base = new Map(fixed);
  for (const card of naturals) {
    if (card[0] !== suit) {
      return null;
    }
    if (card[1] !== 'A') {
      const position = LADDER.indexOf(card[1]);
      if (base.has(position)) {
        return null;
      }
      base.set(position, card);
    }
  }
  const aces = naturals.filter((card) => card[1] === 'A').length;
  for (const places of [[[]], [[14], [1]], [[1, 14]]][aces] ?? []) {
    const ladder = new Map(base);
    if (places.some((position) => ladder.has(position))) {
      continue;
    }
    places.forEach((position) => ladder.set(position, `${suit}A`));
    let left = cards.length - naturals.length;
    let low = Math.min(...ladder.keys());
    let high = Math.max(...ladder.keys());
    for (let position = low; position <= high; position++) {
      if (!ladder.has(position)) {
        ladder.set(position, JOKER);
        left--;
      }
    }
    for (; left > 0 && (high < 14 || low > 1); left--) {
      ladder.set(high < 14 ? ++high : --low, JOKER);
    }
    const laid = Array.from({ length: high - low + 1 }, (_, index) => ladder.get(low + index)!);
    if (left === 0 && laid.length >= 3 && naturalsOf(laid).length * 2 > laid.length) {
      return { type: 'run', cards: laid, suit, start: low };
    }
  }
  return null;
}

/** Maakt een setje of straatje van deze kaarten, in welke volgorde ook; null als het er geen is. */
export function makeMeld(cards: readonly string[]): Meld | null {
  const [first, second] = naturalsOf(cards);
  if (cards.length < 3 || !second) {
    return null;
  }
  return first[1] === second[1] ? makeSet(cards) : makeRun(first[0], new Map(), cards);
}

/** Legt kaarten aan bij een combinatie op tafel; null als ze daar niet passen. */
export function addTo<T extends Meld>(meld: T, cards: readonly string[]): T | null {
  if (cards.length === 0) {
    return null;
  }
  const after =
    meld.type === 'set'
      ? makeSet([...meld.cards, ...cards])
      : makeRun(
          meld.suit ?? '',
          new Map(meld.cards.map((card, index) => [(meld.start ?? 1) + index, card])),
          cards,
        );
  return after && { ...meld, ...after };
}

/** Ligt hier een joker die voor deze kaart te ruilen is? */
export function canSwap(meld: Meld, card: string): boolean {
  return meld.cards.some(
    (laid, index) =>
      laid === JOKER &&
      card !== JOKER &&
      (meld.type === 'run'
        ? standsFor(meld, index) === card
        : makeSet(meld.cards.map((old, i) => (i === index ? card : old))) !== null),
  );
}

/** Hoe ver je bent met wat er nodig is om op tafel te komen. */
export interface Progress {
  readonly have: number;
  readonly need: number;
  readonly enough: boolean;
}

/** `left` is het aantal kaarten dat je overhoudt. */
export function progressOf(
  requirement: Requirement,
  melds: readonly Meld[],
  left: number,
): Progress {
  const runs = melds.filter((meld) => meld.type === 'run');
  const total = melds.reduce((sum, meld) => sum + pointsOf(meld), 0);
  const suits = [...SUIT_ORDER].map((suit) =>
    runs.filter((run) => run.suit === suit).reduce((sum, run) => sum + pointsOf(run), 0),
  );
  const longest = Math.max(0, ...runs.map((run) => run.cards.length));
  const [have, need] = {
    suit40: [Math.max(...suits), 40],
    any40: [total, 40],
    any30: [total, 30],
    free: [melds.length, 1],
    run4: [longest, 4],
    run5: [longest, 5],
    all: [melds.length && left <= 1 ? 1 : 0, 1],
  }[requirement];
  return { have, need, enough: have >= need };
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

/** Je hand op kleur (voor straatjes) of op rang (voor setjes), met de jokers achteraan. */
export function sortHand(hand: readonly string[], by: 'suit' | 'rank'): string[] {
  const order = (card: string): number => {
    const suit = SUIT_ORDER.indexOf(card[0]);
    const rank = RANK_ORDER.indexOf(card[1]);
    return card === JOKER ? 999 : by === 'suit' ? suit * 20 + rank : rank * 20 + suit;
  };
  return [...hand].sort((a, b) => order(a) - order(b));
}
