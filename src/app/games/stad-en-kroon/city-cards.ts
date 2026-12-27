export type CityColor = 'yellow' | 'blue' | 'green' | 'red' | 'purple';

/** De gebouwen, gelijk aan `CityCards` op de server: kleur en prijs. */
export const BUILDINGS = {
  landgoed: ['yellow', 3],
  slot: ['yellow', 4],
  residentie: ['yellow', 5],
  kapel: ['blue', 1],
  abdij: ['blue', 2],
  priorij: ['blue', 3],
  basiliek: ['blue', 5],
  herberg: ['green', 1],
  markthal: ['green', 2],
  bakkerij: ['green', 2],
  weverij: ['green', 3],
  werf: ['green', 4],
  gildehuis: ['green', 5],
  wachthuis: ['red', 1],
  gevang: ['red', 2],
  arsenaal: ['red', 3],
  burcht: ['red', 5],
  sterrenwacht: ['purple', 5],
  boekenzaal: ['purple', 6],
  werkplaats: ['purple', 5],
  pandjeshuis: ['purple', 5],
  vesting: ['purple', 3],
  doolhof: ['purple', 2],
  schatkamer: ['purple', 5],
  stadspoort: ['purple', 6],
} as const satisfies Readonly<Record<string, readonly [CityColor, number]>>;

export type Building = keyof typeof BUILDINGS;

export const colorOf = (card: Building): CityColor => BUILDINGS[card][0];
export const priceOf = (card: Building): number => BUILDINGS[card][1];

export const ROLES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** De kleur waar een rol goud voor krijgt. */
export const INCOME: Readonly<Record<number, CityColor>> = {
  4: 'yellow',
  5: 'blue',
  6: 'green',
  8: 'red',
};

export interface CityScore {
  readonly seat: number;
  readonly gold: number;
  readonly buildings: number;
  readonly colors: number;
  readonly complete: number;
  readonly treasury: number;
  readonly total: number;
}

export interface CityPlayerView {
  readonly seat: number;
  readonly gold: number;
  readonly cards: number;
  readonly city: readonly Building[];
  readonly points: number;
  /** Rollen van deze ronde die al geroepen zijn. */
  readonly roles: readonly number[];
  readonly chosen: number;
}

export interface RoleCall {
  readonly role: number;
  readonly seat: number | null;
}

/** De kijk op het spel, zoals `CityCrown::view()` op de server hem geeft. */
export interface CityView {
  readonly settings: { readonly cityPlan: string; readonly purple: 'on' | 'off' };
  readonly size: number;
  readonly round: number;
  readonly crownSeat: number;
  readonly firstSeat: number | null;
  readonly deck: number;
  readonly activeSeat: number | null;
  readonly players: readonly CityPlayerView[];
  readonly hand: readonly Building[];
  readonly myRoles: readonly number[];
  /** Rollen die jij zag en doorgaf. */
  readonly passed: readonly number[];
  readonly draft: {
    readonly left: number;
    readonly dropping: boolean;
    readonly choices: readonly number[];
  } | null;
  readonly open: readonly number[];
  readonly called: number;
  readonly role: number | null;
  readonly murdered: number | null;
  readonly robbed: number | null;
  readonly revealed: readonly RoleCall[];
  readonly options: {
    readonly gather: boolean;
    readonly cards: boolean;
    readonly drawn: readonly Building[] | null;
    readonly keep: number;
    readonly build: readonly Building[];
    readonly buildsLeft: number;
    readonly income: number;
    readonly name: readonly number[];
    readonly magic: boolean;
    readonly destroy: Readonly<Record<string, readonly Building[]>>;
    readonly workshop: boolean;
    readonly pawn: boolean;
    readonly end: boolean;
  } | null;
  readonly result: {
    readonly scores: readonly CityScore[];
    readonly winners: readonly number[];
  } | null;
}
