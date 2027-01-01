import { Type } from '@angular/core';
import { GameEvent, GameResult, SeatView } from '../core/lobby/lobby.models';

/**
 * Wat het platform aan de component van een game meegeeft. Een game-component declareert voor elk
 * veld een `input()` met dezelfde naam, en stuurt een zet met `submit(zet)`.
 */
export interface GameComponentInputs {
  /** Jouw kijk op het spel, zoals de server hem geeft (de vorm hangt van de game af). */
  readonly view: unknown;
  readonly seats: readonly SeatView[];
  readonly mySeatNo: number;
  /** Plaatsen die nu mogen zetten. */
  readonly activeSeats: readonly number[];
  /** Null zolang het spel loopt. */
  readonly result: GameResult | null;
  /** De zetlog: de laatste publieke gebeurtenissen. Speel ze af met `GameEventFeed`. Leeg bij games zonder zetlog. */
  readonly events: readonly GameEvent[];
  /** True zolang een zet onderweg is of het spel afgelopen is. */
  readonly disabled: boolean;
  /** Stuurt een zet naar de server; de server valideert en antwoordt met de nieuwe staat. */
  readonly submit: (move: unknown) => Promise<void>;
}

/**
 * De frontend-component per game, lazy geladen uit `games/<slug>/`. Een game komt hier pas in
 * zodra hij gebouwd is (zie docs/game-contract.md).
 */
export const GAME_COMPONENTS: Readonly<Record<string, () => Promise<Type<unknown>>>> = {
  'tic-tac-toe': () => import('./tic-tac-toe/tic-tac-toe').then((m) => m.TicTacToe),
  '31-en': () => import('./thirty-one/thirty-one').then((m) => m.ThirtyOne),
  'super-tic-tac-toe': () =>
    import('./super-tic-tac-toe/super-tic-tac-toe').then((m) => m.SuperTicTacToe),
  commander: () => import('./commander/commander').then((m) => m.Commander),
  mancala: () => import('./mancala/mancala').then((m) => m.Mancala),
  'vuur-en-ijs': () => import('./vuur-en-ijs/vuur-en-ijs').then((m) => m.VuurEnIjs),
  'zesde-kaart': () => import('./zesde-kaart/zesde-kaart').then((m) => m.ZesdeKaart),
  'klein-hartenjagen': () =>
    import('./klein-hartenjagen/klein-hartenjagen').then((m) => m.KleinHartenjagen),
  jokeren: () => import('./jokeren/jokeren').then((m) => m.Jokeren),
  hofpost: () => import('./hofpost/hofpost').then((m) => m.Hofpost),
  blufpoker: () => import('./blufpoker/blufpoker').then((m) => m.Blufpoker),
  maxxen: () => import('./maxxen/maxxen').then((m) => m.Maxxen),
  'canasta-1v1': () => import('./canasta/canasta').then((m) => m.Canasta),
  'canasta-2v2': () => import('./canasta/canasta').then((m) => m.Canasta),
  'canasta-1v1v1': () => import('./canasta/canasta').then((m) => m.Canasta),
  'schaken-zonder-beurten': () =>
    import('./schaken-zonder-beurten/schaken-zonder-beurten').then((m) => m.SchakenZonderBeurten),
  vechtschaak: () => import('./vechtschaak/vechtschaak').then((m) => m.Vechtschaak),
  'stad-en-kroon': () => import('./stad-en-kroon/stad-en-kroon').then((m) => m.StadEnKroon),
  pandatuin: () => import('./pandatuin/pandatuin').then((m) => m.Pandatuin),
  nim: () => import('./nim/nim').then((m) => m.Nim),
  wolvenuur: () => import('./wolvenuur/wolvenuur').then((m) => m.Wolvenuur),
};

/**
 * Optionele voorkeurencomponent per game, getoond in de lobby (zie `GamePreferences`). Voor
 * voorkeuren die elke speler voor zichzelf kiest, zoals de achterkant van de kaarten. De component
 * heeft geen inputs en bewaart de keuze zelf, bijvoorbeeld in localStorage.
 */
export const GAME_PREFERENCES: Readonly<Record<string, () => Promise<Type<unknown>>>> = {
  '31-en': () => import('./cards/card-preferences-panel').then((m) => m.CardPreferencesPanel),
  jokeren: () => import('./cards/card-preferences-panel').then((m) => m.CardPreferencesPanel),
  'klein-hartenjagen': () =>
    import('./cards/card-preferences-panel').then((m) => m.CardPreferencesPanel),
  'zesde-kaart': () => import('./cards/card-back-preferences').then((m) => m.CardBackPreferences),
  hofpost: () => import('./cards/card-back-preferences').then((m) => m.CardBackPreferences),
  'stad-en-kroon': () => import('./cards/card-back-preferences').then((m) => m.CardBackPreferences),
  'canasta-1v1': () => import('./canasta/canasta-preferences').then((m) => m.CanastaPreferences),
  'canasta-2v2': () => import('./canasta/canasta-preferences').then((m) => m.CanastaPreferences),
  'canasta-1v1v1': () => import('./canasta/canasta-preferences').then((m) => m.CanastaPreferences),
};

/** Games die tijdens het spel zelf een knop voor de voorkeuren tonen. */
export const OWN_PREFERENCES_BUTTON: ReadonlySet<string> = new Set(['31-en']);

/** Kaartspellen: op een breed scherm staat het log met alle meldingen naast het spel. */
export const CARD_GAMES: ReadonlySet<string> = new Set([
  'jokeren',
  '31-en',
  'canasta-1v1',
  'canasta-2v2',
  'canasta-1v1v1',
  'zesde-kaart',
  'klein-hartenjagen',
  'hofpost',
  'stad-en-kroon',
]);

/**
 * Games in twee teams: wie op plaats 1 en 3 zit speelt tegen plaats 2 en 4. De lobby laat de teams zien
 * en een beheerder kan er spelers omwisselen.
 */
export const TEAM_GAMES: ReadonlySet<string> = new Set(['canasta-2v2']);

/**
 * Games die tijdens het spel de volle paginabreedte willen hebben (bijvoorbeeld voor een ronde tafel
 * op een groot scherm). Alle andere games staan in de smalle kolom.
 */
export const WIDE_GAMES: ReadonlySet<string> = new Set([
  'jokeren',
  '31-en',
  'canasta-1v1',
  'canasta-2v2',
  'canasta-1v1v1',
  'vechtschaak',
  'schaken-zonder-beurten',
  'stad-en-kroon',
  'pandatuin',
  'commander',
]);

/** Games waarin chatten alleen in de lobby kan (op de server: `SecretGame`). */
export const LOBBY_CHAT_GAMES: ReadonlySet<string> = new Set(['wolvenuur']);

/** Brede games die ook op een heel breed scherm alle ruimte willen, zonder maximum. */
export const FULL_WIDTH_GAMES: ReadonlySet<string> = new Set([
  'canasta-1v1',
  'canasta-2v2',
  'canasta-1v1v1',
  'commander',
]);
