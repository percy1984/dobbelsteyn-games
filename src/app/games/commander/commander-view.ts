import { I18n } from '../../core/i18n/i18n';

/** De vaste gegevens van een kaart; meerdere kaarten in een stand delen ze. */
export interface CardInfo {
  readonly name: string;
  readonly cost?: string;
  readonly type: string;
  readonly text?: string;
  readonly colors?: string;
  /** Pad van het plaatje bij Scryfall. Ontbreekt bij fiches. */
  readonly image?: string;
}

/** Een kaart op een plek in het spel. */
export interface CardState {
  readonly id: number;
  /** Plek in `TableView.defs`; ontbreekt bij een kaart die je niet mag zien. */
  readonly def?: number;
  readonly hidden?: boolean;
  readonly token?: boolean;
  readonly commander?: boolean;
  readonly power?: number;
  readonly toughness?: number;
  readonly damage?: number;
  readonly sick?: boolean;
  readonly loyalty?: string | number;
  readonly tapped?: boolean;
  readonly faceDown?: boolean;
  readonly attacking?: boolean;
  readonly blocking?: boolean;
  readonly phased?: boolean;
  readonly counters?: Readonly<Record<string, number>>;
  /** Zit vast aan deze kaart. */
  readonly on?: number;
  /** Je mag hem nu aanwijzen. */
  readonly sel?: boolean;
  readonly chosen?: boolean;
  /** Je kunt er nu iets mee doen. */
  readonly act?: boolean;
}

export interface PlayerState {
  readonly seat: number;
  readonly name: string;
  readonly life: number;
  readonly lost?: boolean;
  readonly priority?: boolean;
  readonly sel?: boolean;
  readonly chosen?: boolean;
  readonly hand: number;
  readonly library: number;
  readonly counters?: Readonly<Record<string, number>>;
  readonly mana?: Readonly<Record<string, number>>;
  readonly commanderDamage?: readonly { readonly name: string; readonly n: number }[];
  readonly battlefield: readonly CardState[];
  readonly command: readonly CardState[];
  readonly graveyard: readonly CardState[];
  readonly exile: readonly CardState[];
  /** Kaarten op de stapel die jij nu mag zien. */
  readonly seen?: readonly CardState[];
  /** Kaarten in de hand van een ander die jij nu mag zien. */
  readonly shown?: readonly CardState[];
}

export interface StackItem {
  readonly id: number;
  readonly text: string;
  readonly seat?: number;
  readonly card?: CardState;
  readonly sel?: boolean;
  readonly targets?: readonly string[];
}

export interface AskOption {
  readonly text: string;
  readonly card?: CardState;
  readonly seat?: number;
  readonly lethal?: number;
  readonly min?: number;
  readonly max?: number;
}

/** Een vraag waar het spel op wacht. */
export interface Ask {
  readonly id: number;
  readonly kind: 'one' | 'many' | 'order' | 'reveal' | 'number' | 'confirm' | 'amounts';
  readonly title: string;
  readonly text?: string;
  readonly yes?: string;
  readonly no?: string;
  readonly min?: number;
  readonly max?: number;
  readonly total?: number;
  readonly options?: readonly AskOption[];
  readonly about?: CardState;
  /** De opties zijn maar voorbeelden; je mag ook zelf een kaartnaam intikken. */
  readonly find?: boolean;
}

export interface Prompt {
  readonly kind: string;
  readonly step: number;
  readonly mine: boolean;
  readonly text: string;
  readonly ok?: string;
  readonly cancel?: string;
  readonly about?: CardState;
}

/** De tafel zoals de spelcomputer hem voor jou tekent. */
export interface TableView {
  readonly me: number;
  readonly turn: number;
  readonly phase: string;
  readonly active?: number;
  readonly players: readonly PlayerState[];
  readonly hand: readonly CardState[];
  readonly stack: readonly StackItem[];
  readonly combat: readonly {
    readonly id: number;
    readonly seat?: number;
    readonly card?: number;
    readonly blockers: readonly number[];
  }[];
  readonly log: readonly { readonly type: string; readonly text: string }[];
  readonly ask?: Ask;
  readonly input: Prompt;
  readonly full: boolean;
  /** Meldingen van de laatste seconden, zoals de uitslag van een muntworp. */
  readonly notes?: readonly string[];
  /** Kaarten die een ander je nu laat zien. */
  readonly revealed?: readonly CardState[];
  /** Kaarten die je mag kiezen maar die nergens op tafel liggen. */
  readonly elsewhere?: readonly CardState[];
  readonly defs: readonly CardInfo[];
}

/** De kijk op het spel, zoals `Commander::view()` op de server hem geeft. */
export interface CommanderView {
  readonly phase: 'decks' | 'waiting' | 'playing' | 'over';
  readonly pool: 'toernooi' | 'kant-en-klaar' | 'alles';
  readonly chosen: readonly number[];
  readonly myDeck: number | null;
  readonly problem: string | null;
  readonly pending: number;
  readonly table: TableView | null;
}

export interface DeckInfo {
  readonly id: number;
  readonly kind: string;
  readonly name: string;
  readonly chiefs: readonly string[];
  readonly image?: string | null;
  readonly colors: string;
  /** Alleen bij een toernooideck. */
  readonly place?: number;
  readonly players?: number;
  readonly event?: string | null;
}

/** Gelijke kaarten op een stapeltje, bijvoorbeeld vijf dezelfde landen. */
export interface CardGroup {
  readonly card: CardState;
  readonly count: number;
  readonly attached: boolean;
}

/**
 * Legt gelijke kaarten op een stapeltje en zet wat ergens aan vastzit er direct achter. Een kaart waar
 * iets aan vastzit staat altijd los.
 */
export function groupCards(cards: readonly CardState[]): readonly CardGroup[] {
  const ids = new Set(cards.map((card) => card.id));
  const parts = new Map<number, CardState[]>();
  for (const card of cards) {
    if (card.on !== undefined && ids.has(card.on)) {
      parts.set(card.on, [...(parts.get(card.on) ?? []), card]);
    }
  }
  const hosts = new Set(cards.map((card) => card.on));
  const groups = new Map<string, { card: CardState; count: number; attached: boolean }>();
  const add = (card: CardState, attached: boolean): void => {
    const single = attached || card.on !== undefined || hosts.has(card.id) || card.hidden;
    const key = single ? `#${card.id}` : JSON.stringify({ ...card, id: 0 });
    const known = groups.get(key);
    if (known) {
      known.count++;
    } else {
      groups.set(key, { card, count: 1, attached });
    }
    for (const part of parts.get(card.id) ?? []) {
      parts.delete(card.id);
      add(part, true);
    }
  };
  for (const card of cards) {
    if (card.on === undefined || !ids.has(card.on)) {
      add(card, false);
    }
  }
  return [...groups.values()];
}

export function infoOf(card: CardState | undefined, defs: readonly CardInfo[]): CardInfo | null {
  return card?.def === undefined ? null : (defs[card.def] ?? null);
}

export function isLand(card: CardState, defs: readonly CardInfo[]): boolean {
  const type = infoOf(card, defs)?.type ?? '';
  return type.includes('Land') && !type.includes('Creature');
}

export function isEquipment(info: CardInfo | null): boolean {
  return info?.type.includes('Equipment') ?? false;
}

/** Adres van een kaartplaatje; `small` is ruim genoeg voor op tafel. */
export function imageUrl(path: string, size: 'small' | 'normal'): string {
  return `https://cards.scryfall.io/${path.replace(/^normal\//, `${size}/`)}`;
}

/** Alles wat je aan een kaart kunt zien, voor schermlezers en bij het bekijken. */
export function describeCard(
  i18n: I18n,
  card: CardState,
  info: CardInfo | null,
  count = 1,
): string {
  if (!info) {
    return i18n.t('game.commander.card.hidden');
  }
  const marks: string[] = [];
  if (count > 1) {
    marks.push(i18n.t('game.commander.card.count', { count }));
  }
  if (card.power !== undefined) {
    marks.push(`${card.power}/${card.toughness}`);
  }
  for (const key of ['tapped', 'sick', 'attacking', 'blocking', 'phased', 'chosen'] as const) {
    if (card[key]) {
      marks.push(i18n.t(`game.commander.card.${key}`));
    }
  }
  if (card.damage) {
    marks.push(i18n.t('game.commander.card.damage', { count: card.damage }));
  }
  if (card.loyalty !== undefined) {
    marks.push(i18n.t('game.commander.card.loyalty', { count: card.loyalty }));
  }
  for (const [name, n] of Object.entries(card.counters ?? {})) {
    marks.push(`${n}× ${name}`);
  }
  return [info.name, ...marks].join(', ');
}
