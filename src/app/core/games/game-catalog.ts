/** Eén game in het platform. De getoonde naam staat in de vertalingen (`game.<slug>.name`). */
export interface GameInfo {
  /** Gebruikt in de route en in de API, bijvoorbeeld `tic-tac-toe`. */
  readonly slug: string;
  /** Alleen speelbare games zijn klikbaar op het overzicht. */
  readonly playable: boolean;
  /** Afbeelding voor de tegel, relatief aan de app (bijvoorbeeld `images/games/31-en.webp`). Zonder: de initialen. */
  readonly image?: string;
}

/**
 * Alle geplande games, in de volgorde van het overzicht. Een game wordt speelbaar
 * door `playable` op true te zetten zodra de game gebouwd is.
 */
export const GAMES: readonly GameInfo[] = [
  { slug: 'mancala', playable: true, image: 'images/games/mancala.svg' },
  { slug: 'nim', playable: true, image: 'images/games/nim.svg' },
  { slug: 'tic-tac-toe', playable: true, image: 'images/games/tic-tac-toe.svg' },
  { slug: 'super-tic-tac-toe', playable: true, image: 'images/games/super-tic-tac-toe.svg' },
  { slug: 'zesde-kaart', playable: true, image: 'images/games/zesde-kaart.svg' },
  { slug: '31-en', playable: true, image: 'images/games/31-en.webp' },
  { slug: 'blufpoker', playable: true, image: 'images/games/blufpoker.svg' },
  { slug: 'klein-hartenjagen', playable: true, image: 'images/games/klein-hartenjagen.svg' },
  { slug: 'canasta-1v1', playable: true, image: 'images/games/canasta-1v1.svg' },
  { slug: 'canasta-2v2', playable: true, image: 'images/games/canasta-2v2.svg' },
  { slug: 'canasta-1v1v1', playable: true, image: 'images/games/canasta-1v1v1.svg' },
  { slug: 'drie-op-een-rij', playable: true, image: 'images/games/drie-op-een-rij.svg' },
  { slug: 'hofpost', playable: true, image: 'images/games/hofpost.svg' },
  { slug: 'stad-en-kroon', playable: true, image: 'images/games/stad-en-kroon.svg' },
  { slug: 'pandatuin', playable: true, image: 'images/games/pandatuin.svg' },
  { slug: 'vuur-en-ijs', playable: true, image: 'images/games/vuur-en-ijs.svg' },
  { slug: 'maxxen', playable: true, image: 'images/games/maxxen.svg' },
  { slug: 'vechtschaak', playable: true, image: 'images/games/vechtschaak.svg' },
  {
    slug: 'schaken-zonder-beurten',
    playable: true,
    image: 'images/games/schaken-zonder-beurten.svg',
  },
  { slug: 'commander', playable: true, image: 'images/games/commander.svg' },
  { slug: 'wolvenuur', playable: true, image: 'images/games/wolvenuur.svg' },
];
