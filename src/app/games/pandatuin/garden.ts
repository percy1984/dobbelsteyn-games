export type PlotColor = 'green' | 'yellow' | 'pink';
export type Improvement = 'watershed' | 'fertilizer' | 'enclosure';
export type Weather = 'sun' | 'rain' | 'wind' | 'storm' | 'clouds' | 'choice';
export type Action = 'plots' | 'channel' | 'gardener' | 'panda' | 'goal';
export type GoalKind = 'plots' | 'garden' | 'panda';

export const COLORS: readonly PlotColor[] = ['green', 'yellow', 'pink'];
export const IMPROVEMENTS: readonly Improvement[] = ['watershed', 'fertilizer', 'enclosure'];
export const ACTIONS: readonly Action[] = ['plots', 'channel', 'gardener', 'panda', 'goal'];
export const KINDS: readonly GoalKind[] = ['plots', 'garden', 'panda'];
export const POND = '0,0';

export interface Plot {
  readonly at: string;
  readonly color: PlotColor;
  readonly bamboo: number;
  readonly improvement: Improvement | null;
}

export interface PandaPlayer {
  readonly seat: number;
  readonly goals: number;
  readonly done: readonly string[];
  readonly points: number;
  readonly eaten: Readonly<Record<PlotColor, number>>;
  readonly channels: number;
  readonly improvements: Readonly<Record<Improvement, number>>;
}

export interface PandaScore {
  readonly seat: number;
  readonly plots: number;
  readonly garden: number;
  readonly panda: number;
  readonly bonus: number;
  readonly total: number;
}

/** De kijk op het spel, zoals `PandaGarden::view()` op de server hem geeft. */
export interface PandaView {
  readonly plots: readonly Plot[];
  readonly channels: readonly string[];
  readonly gardener: string;
  readonly panda: string;
  readonly deck: number;
  readonly stock: {
    readonly channels: number;
    readonly improvements: Readonly<Record<Improvement, number>>;
    readonly goals: Readonly<Record<GoalKind, number>>;
  };
  readonly goal: number;
  readonly lastRound: boolean;
  readonly players: readonly PandaPlayer[];
  readonly hand: readonly {
    readonly goal: string;
    readonly points: number;
    readonly reached: boolean;
  }[];
  readonly turn: {
    readonly seat: number;
    readonly weather: Weather | null;
    readonly need: 'choice' | 'clouds' | 'rain' | 'storm' | 'place' | null;
    readonly left: number;
    readonly used: readonly Action[];
  } | null;
  readonly options: {
    readonly actions: readonly Action[];
    readonly end: boolean;
    readonly weather: readonly Weather[];
    readonly rain: readonly string[];
    readonly storm: readonly string[];
    readonly drawn: readonly {
      readonly color: PlotColor;
      readonly improvement: Improvement | null;
    }[];
    readonly spots: readonly string[];
    readonly gardener: readonly string[];
    readonly panda: readonly string[];
    readonly edges: readonly string[];
    readonly improve: readonly string[];
  } | null;
  readonly result: {
    readonly scores: readonly PandaScore[];
    readonly winners: readonly number[];
  } | null;
}

// Meetkunde: zeshoeken met de punt omhoog. Een plek is "q,r", een kanaal "plek|plek".

/** De zijde van een zeshoek, in eenheden van de tekening. */
export const SIDE = 50;
const WIDTH = SIDE * Math.sqrt(3);

export const spotOf = (at: string): readonly [number, number] => {
  const [q, r] = at.split(',').map(Number);
  return [q, r];
};

export function center(at: string): { readonly x: number; readonly y: number } {
  const [q, r] = spotOf(at);
  return { x: WIDTH * (q + r / 2), y: SIDE * 1.5 * r };
}

/** De punten van een zeshoek rond (x, y), voor `<polygon>`. */
export function hexagon(x: number, y: number, side = SIDE): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    return `${(x + side * Math.cos(angle)).toFixed(1)},${(y + side * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

/** De twee uiteinden en het midden van een kanaal. */
export function edgeLine(edge: string) {
  const [a, b] = edge.split('|').map(center);
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  // Haaks op de lijn tussen de twee middens, een halve zijde naar beide kanten.
  const dx = (-(b.y - a.y) / WIDTH) * (SIDE / 2);
  const dy = ((b.x - a.x) / WIDTH) * (SIDE / 2);
  return { x, y, x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy };
}

/** Ligt dit perceel aan het water: naast de vijver, aan een kanaal of met een bron? */
export function isWet(plot: Plot, channels: readonly string[]): boolean {
  const [q, r] = spotOf(plot.at);
  return (
    plot.improvement === 'watershed' ||
    Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 1 ||
    channels.some((channel) => channel.split('|').includes(plot.at))
  );
}

// Opdrachten: de naam zegt alles, zie `PandaGoals` op de server.

const SHAPES: Readonly<Record<string, readonly string[]>> = {
  triangle: ['0,0', '1,0', '0,1'],
  line: ['0,0', '1,0', '2,0'],
  curve: ['0,0', '1,0', '1,1'],
  diamond: ['0,0', '1,0', '0,1', '1,1'],
};

export type Goal =
  | {
      readonly kind: 'plots';
      readonly shape: string;
      readonly cells: readonly { readonly at: string; readonly color: PlotColor }[];
    }
  | {
      readonly kind: 'garden';
      readonly color: PlotColor;
      readonly count: number;
      readonly height: number;
      readonly improvement: Improvement | 'none' | 'any';
    }
  | { readonly kind: 'panda'; readonly eats: readonly PlotColor[] };

export function parseGoal(name: string): Goal {
  const [kind, a, b, c] = name.split('-');
  if (kind === 'plots') {
    const colors = [b, b, c ?? b, c ?? b] as PlotColor[];
    return { kind, shape: a, cells: SHAPES[a].map((at, i) => ({ at, color: colors[i] })) };
  }
  if (kind === 'garden') {
    const color = a as PlotColor;
    return b === 'many'
      ? { kind, color, count: 4 - COLORS.indexOf(color), height: 3, improvement: 'any' }
      : { kind, color, count: 1, height: 4, improvement: b as Improvement | 'none' };
  }
  return { kind: 'panda', eats: a === 'all' ? COLORS : [a as PlotColor, a as PlotColor] };
}
