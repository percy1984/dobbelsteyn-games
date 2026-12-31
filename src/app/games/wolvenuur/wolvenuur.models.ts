export type Role =
  'wolf' | 'shadow' | 'villager' | 'stargazer' | 'herbalist' | 'bellringer' | 'tracker' | 'wisp';

export type NightStep = 'stargazer' | 'herbalist' | 'wolves' | 'tracker';

/** Alleen voor wie nu geroepen is; wie slaapt krijgt null. */
export interface AwakeView {
  readonly step: NightStep;
  readonly targets: readonly number[];
  readonly pick: number | null;
  readonly mates: readonly { readonly seat: number; readonly pick: number | null }[];
  readonly learned: readonly { readonly seat: number; readonly value: boolean }[];
}

/** Iets dat de telefoon met de stem hardop moet zeggen. */
export interface Cue {
  readonly id: number;
  readonly key: string;
  readonly seat: number | null;
}

/** De kijk op het spel, zoals `Wolvenuur::viewAt()` op de server hem geeft. */
export interface WolvenuurView {
  readonly phase: 'roles' | 'night' | 'dawn' | 'day' | 'vote' | 'verdict' | 'over';
  readonly night: number;
  readonly deck: readonly { readonly role: Role; readonly count: number }[];
  readonly players: readonly {
    readonly seat: number;
    readonly alive: boolean;
    readonly role: Role | null;
  }[];
  readonly myRole: Role;
  readonly awake: AwakeView | null;
  readonly ready: readonly number[];
  readonly voted: readonly number[];
  /** -1 is blanco. */
  readonly myVote: number | null;
  readonly last: {
    readonly type: 'night' | 'vote';
    readonly seat: number | null;
    readonly votes: readonly { readonly seat: number; readonly target: number | null }[];
  } | null;
  /** De vorige stemrondes, oudste eerst; `seat` is wie eruit ging. */
  readonly rounds: readonly {
    readonly day: number;
    readonly seat: number | null;
    readonly votes: readonly { readonly seat: number; readonly target: number | null }[];
  }[];
  readonly winner: 'village' | 'wolves' | 'wisp' | null;
  readonly remaining: number | null;
  readonly paused: boolean;
  readonly voice: number | null;
  readonly cues: readonly Cue[];
}
