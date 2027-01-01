import type { GameGuide } from './guide.models';

const canasta = () => import('./content/canasta').then((m) => m.GUIDE);

/** De uitleg per spel: speelbare stappen en de complete regels. Wordt pas opgehaald als iemand hem opent. */
export const GUIDES: Readonly<Record<string, () => Promise<GameGuide>>> = {
  '31-en': () => import('./content/thirty-one').then((m) => m.GUIDE),
  blufpoker: () => import('./content/blufpoker').then((m) => m.GUIDE),
  'canasta-1v1': canasta,
  'canasta-1v1v1': canasta,
  'canasta-2v2': canasta,
  commander: () => import('./content/commander').then((m) => m.GUIDE),
  hofpost: () => import('./content/hofpost').then((m) => m.GUIDE),
  jokeren: () => import('./content/jokeren').then((m) => m.GUIDE),
  'klein-hartenjagen': () => import('./content/klein-hartenjagen').then((m) => m.GUIDE),
  mancala: () => import('./content/mancala').then((m) => m.GUIDE),
  maxxen: () => import('./content/maxxen').then((m) => m.GUIDE),
  nim: () => import('./content/nim').then((m) => m.GUIDE),
  pandatuin: () => import('./content/pandatuin').then((m) => m.GUIDE),
  'schaken-zonder-beurten': () => import('./content/schaken-zonder-beurten').then((m) => m.GUIDE),
  'stad-en-kroon': () => import('./content/stad-en-kroon').then((m) => m.GUIDE),
  'super-tic-tac-toe': () => import('./content/super-tic-tac-toe').then((m) => m.GUIDE),
  'tic-tac-toe': () => import('./content/tic-tac-toe').then((m) => m.GUIDE),
  vechtschaak: () => import('./content/vechtschaak').then((m) => m.GUIDE),
  'vuur-en-ijs': () => import('./content/vuur-en-ijs').then((m) => m.GUIDE),
  wolvenuur: () => import('./content/wolvenuur').then((m) => m.GUIDE),
  'zesde-kaart': () => import('./content/zesde-kaart').then((m) => m.GUIDE),
};
