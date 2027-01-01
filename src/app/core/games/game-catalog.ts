export type GameKind = 'cards' | 'board' | 'dice' | 'puzzle';

/** Eén game in het platform. De getoonde naam staat in de vertalingen (`game.<slug>.name`). */
export interface GameInfo {
  /** Gebruikt in de route en in de API, bijvoorbeeld `tic-tac-toe`. */
  readonly slug: string;
  /** Alleen speelbare games zijn klikbaar op het overzicht. */
  readonly playable: boolean;
  /** Afbeelding voor de tegel, relatief aan de app (bijvoorbeeld `images/games/31-en.webp`). Zonder: de initialen. */
  readonly image?: string;
  /** Kleinste en grootste aantal spelers; gelijk aan `minPlayers()` en `maxPlayers()` op de server. */
  readonly players: readonly [number, number];
  /** Waar je de game onder vindt op het overzicht. */
  readonly kind: GameKind;
  /**
   * Met hoeveel bots je meteen kunt spelen. Zonder dit veld is er geen knop "Speel nu" (bijvoorbeeld
   * omdat de game geen lobby heeft of eerst een deck vraagt).
   */
  readonly bots?: number;
}

/**
 * Alle geplande games, in de standaardvolgorde van het overzicht: eerst de favorieten, daarna op
 * alfabet. Een bezoeker kan de volgorde zelf aanpassen (`PlayerPrefs.gameOrder`). Een game wordt speelbaar
 * door `playable` op true te zetten zodra de game gebouwd is.
 */
export const GAMES: readonly GameInfo[] = [
  {
    slug: '31-en',
    playable: true,
    image: 'images/games/31-en.webp',
    players: [2, 8],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'drie-op-een-rij',
    playable: true,
    image: 'images/games/drie-op-een-rij.svg',
    players: [1, 1],
    kind: 'puzzle',
  },
  {
    slug: 'canasta-2v2',
    playable: true,
    image: 'images/games/canasta-2v2.svg',
    players: [4, 4],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'super-tic-tac-toe',
    playable: true,
    image: 'images/games/super-tic-tac-toe.svg',
    players: [2, 2],
    kind: 'puzzle',
    bots: 1,
  },
  {
    slug: 'zesde-kaart',
    playable: true,
    image: 'images/games/zesde-kaart.svg',
    players: [2, 10],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'pandatuin',
    playable: true,
    image: 'images/games/pandatuin.svg',
    players: [2, 4],
    kind: 'board',
    bots: 2,
  },
  {
    slug: 'hofpost',
    playable: true,
    image: 'images/games/hofpost.svg',
    players: [2, 6],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'stad-en-kroon',
    playable: true,
    image: 'images/games/stad-en-kroon.svg',
    players: [2, 7],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'wolvenuur',
    playable: true,
    image: 'images/games/wolvenuur.svg',
    players: [5, 18],
    kind: 'cards',
  },
  {
    slug: 'blufpoker',
    playable: true,
    image: 'images/games/blufpoker.svg',
    players: [2, 8],
    kind: 'dice',
    bots: 3,
  },
  {
    slug: 'canasta-1v1',
    playable: true,
    image: 'images/games/canasta-1v1.svg',
    players: [2, 2],
    kind: 'cards',
    bots: 1,
  },
  {
    slug: 'canasta-1v1v1',
    playable: true,
    image: 'images/games/canasta-1v1v1.svg',
    players: [3, 3],
    kind: 'cards',
    bots: 2,
  },
  {
    slug: 'jokeren',
    playable: true,
    image: 'images/games/jokeren.svg',
    players: [2, 6],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'klein-hartenjagen',
    playable: true,
    image: 'images/games/klein-hartenjagen.svg',
    players: [3, 4],
    kind: 'cards',
    bots: 3,
  },
  {
    slug: 'mancala',
    playable: true,
    image: 'images/games/mancala.svg',
    players: [2, 2],
    kind: 'board',
    bots: 1,
  },
  {
    slug: 'maxxen',
    playable: true,
    image: 'images/games/maxxen.svg',
    players: [2, 10],
    kind: 'dice',
    bots: 3,
  },
  {
    slug: 'commander',
    playable: true,
    image: 'images/games/commander.svg',
    players: [2, 4],
    kind: 'cards',
  },
  {
    slug: 'nim',
    playable: true,
    image: 'images/games/nim.svg',
    players: [2, 2],
    kind: 'puzzle',
    bots: 1,
  },
  {
    slug: 'schaken-zonder-beurten',
    playable: true,
    players: [2, 2],
    kind: 'board',
    bots: 1,
    image: 'images/games/schaken-zonder-beurten.svg',
  },
  {
    slug: 'tic-tac-toe',
    playable: true,
    image: 'images/games/tic-tac-toe.svg',
    players: [2, 2],
    kind: 'puzzle',
    bots: 1,
  },
  {
    slug: 'vechtschaak',
    playable: true,
    image: 'images/games/vechtschaak.svg',
    players: [2, 2],
    kind: 'board',
    bots: 1,
  },
  {
    slug: 'vuur-en-ijs',
    playable: true,
    image: 'images/games/vuur-en-ijs.svg',
    players: [2, 2],
    kind: 'board',
    bots: 1,
  },
];

/** De game met deze slug, of undefined als die niet bestaat. */
export function gameInfo(slug: string): GameInfo | undefined {
  return GAMES.find((game) => game.slug === slug);
}
