import { Service, signal } from '@angular/core';

/** Wat er te horen en te voelen is. Kies wat er op tafel gebeurt, niet hoe het moet klinken. */
export type FxKind =
  | 'tap'
  | 'place'
  | 'card'
  | 'dice'
  | 'coin'
  | 'pop'
  | 'turn'
  | 'tick'
  | 'go'
  | 'bad'
  | 'boom'
  | 'magic'
  | 'win'
  | 'lose';

/** Eén toon: golfvorm, begin- en eindfrequentie (Hz), start en duur (s) en sterkte (0..1). */
type Tone = readonly [OscillatorType, number, number, number, number, number];
/** Eén ruisstoot: middenfrequentie (Hz), start en duur (s) en sterkte (0..1). */
type Noise = readonly [number, number, number, number];

interface Sound {
  readonly tones?: readonly Tone[];
  readonly noise?: readonly Noise[];
  /** Trilpatroon in milliseconden (alleen op toestellen die dat kunnen). */
  readonly buzz?: number | number[];
}

const SOUNDS: Readonly<Record<FxKind, Sound>> = {
  tap: { tones: [['sine', 420, 300, 0, 0.05, 0.25]], buzz: 6 },
  place: {
    tones: [['sine', 190, 90, 0, 0.11, 0.8]],
    noise: [[1400, 0, 0.03, 0.35]],
    buzz: 14,
  },
  card: { noise: [[3200, 0, 0.09, 0.4]], tones: [['sine', 260, 180, 0.05, 0.05, 0.2]], buzz: 10 },
  dice: {
    noise: [
      [1900, 0, 0.03, 0.5],
      [2300, 0.07, 0.03, 0.45],
      [1700, 0.13, 0.03, 0.5],
      [2100, 0.21, 0.03, 0.35],
      [1500, 0.32, 0.04, 0.5],
    ],
    buzz: [12, 50, 12, 60, 18],
  },
  coin: {
    tones: [
      ['triangle', 1320, 1320, 0, 0.07, 0.3],
      ['triangle', 1760, 1760, 0.06, 0.22, 0.3],
    ],
    buzz: 10,
  },
  pop: { tones: [['sine', 380, 820, 0, 0.09, 0.5]], buzz: 8 },
  turn: {
    tones: [
      ['triangle', 587, 587, 0, 0.14, 0.4],
      ['triangle', 880, 880, 0.11, 0.26, 0.4],
    ],
    buzz: [20, 60, 30],
  },
  tick: { tones: [['triangle', 523, 523, 0, 0.12, 0.5]], buzz: 15 },
  go: {
    tones: [
      ['triangle', 784, 784, 0, 0.35, 0.5],
      ['triangle', 1047, 1047, 0, 0.35, 0.35],
    ],
    buzz: 50,
  },
  bad: { tones: [['triangle', 200, 130, 0, 0.2, 0.5]], buzz: [30, 40, 30] },
  boom: {
    tones: [['sine', 130, 38, 0, 0.45, 1]],
    noise: [[420, 0, 0.28, 0.7]],
    buzz: [60, 30, 40],
  },
  magic: {
    tones: [
      ['sine', 880, 880, 0, 0.16, 0.25],
      ['sine', 1175, 1175, 0.07, 0.16, 0.25],
      ['sine', 1568, 1568, 0.14, 0.34, 0.25],
    ],
    buzz: 12,
  },
  win: {
    tones: [
      ['triangle', 523, 523, 0, 0.16, 0.45],
      ['triangle', 659, 659, 0.12, 0.16, 0.45],
      ['triangle', 784, 784, 0.24, 0.16, 0.45],
      ['triangle', 1047, 1047, 0.36, 0.6, 0.5],
      ['triangle', 659, 659, 0.36, 0.6, 0.3],
      ['triangle', 784, 784, 0.36, 0.6, 0.3],
    ],
    buzz: [40, 60, 40, 60, 120],
  },
  lose: {
    tones: [
      ['triangle', 392, 392, 0, 0.22, 0.4],
      ['triangle', 330, 330, 0.2, 0.22, 0.4],
      ['triangle', 262, 247, 0.4, 0.5, 0.4],
    ],
    buzz: 80,
  },
};

const STORAGE_KEY = 'dg.sound';
const VOLUME = 0.3;

/**
 * Geluid en trilling voor alle spellen, zelf gemaakt met Web Audio: geen bestanden, geen licenties en
 * geen verzoeken naar buiten. Eén knop zet beide uit; die keuze wordt per toestel onthouden. Zonder Web
 * Audio of trilmotor (oude browser, iPhone, test) gebeurt er gewoon niets.
 */
@Service()
export class Fx {
  readonly enabled = signal(readEnabled());

  private context: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  toggle(): void {
    this.enabled.update((on) => !on);
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled() ? 'on' : 'off');
    } catch {
      // Zonder opslag geldt de keuze alleen deze sessie.
    }
    this.play('pop');
  }

  play(kind: FxKind): void {
    // Een browser laat pas geluid en trilling toe nadat iemand het scherm heeft aangeraakt.
    if (!this.enabled() || navigator.userActivation?.hasBeenActive === false) {
      return;
    }
    const sound = SOUNDS[kind];
    if (sound.buzz !== undefined && typeof navigator.vibrate === 'function') {
      navigator.vibrate(sound.buzz);
    }
    const ctx = this.audio();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    for (const tone of sound.tones ?? []) {
      this.tone(ctx, tone);
    }
    for (const noise of sound.noise ?? []) {
      this.noise(ctx, noise);
    }
  }

  private tone(ctx: AudioContext, [type, from, to, start, duration, level]: Tone): void {
    const at = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    osc.connect(this.envelope(ctx, at, duration, level));
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  private noise(ctx: AudioContext, [frequency, start, duration, level]: Noise): void {
    const at = ctx.currentTime + start;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer ??= makeNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.9;
    source.connect(filter).connect(this.envelope(ctx, at, duration, level));
    source.start(at);
    source.stop(at + duration + 0.05);
  }

  private envelope(ctx: AudioContext, at: number, duration: number, level: number): GainNode {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level * VOLUME, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(ctx.destination);
    return gain;
  }

  private audio(): AudioContext | null {
    if (!this.context && typeof window !== 'undefined' && window.AudioContext) {
      try {
        this.context = new window.AudioContext();
      } catch {
        return null;
      }
    }
    return this.context;
  }
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}
