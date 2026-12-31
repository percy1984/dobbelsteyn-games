import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Tonen per roep: [frequentie in Hz, start in s, duur in s]. Elke rol heeft een eigen, zelf bedacht motief. */
const MOTIFS: Readonly<Record<string, readonly (readonly [number, number, number])[]>> = {
  wolves: [
    [196, 0, 0.5],
    [294, 0.35, 0.9],
    [233, 1.1, 0.7],
  ],
  stargazer: [
    [1047, 0, 0.3],
    [1397, 0.2, 0.3],
    [1175, 0.4, 0.8],
  ],
  herbalist: [
    [440, 0, 0.35],
    [523, 0.3, 0.35],
    [659, 0.6, 0.6],
  ],
  tracker: [
    [165, 0, 0.12],
    [165, 0.3, 0.12],
    [185, 0.6, 0.12],
    [185, 0.9, 0.12],
  ],
  day: [
    [392, 0, 0.3],
    [494, 0.2, 0.3],
    [587, 0.4, 0.7],
  ],
  night: [
    [330, 0, 0.6],
    [247, 0.5, 1],
  ],
  bell: [
    [262, 0, 1.1],
    [262, 0.7, 1.1],
  ],
};

/** Welk motief hoort bij welke roep, zoals `wake.wolves` of `dawn.victim`. */
export function motifFor(key: string): string {
  const [kind, name] = key.split('.');
  if (kind === 'wake') {
    return name;
  }
  return { sleep: 'night', night: 'night', dawn: 'day', day: 'day' }[kind] ?? 'bell';
}

/**
 * De stem van het spel: eerst een motief (Web Audio), dan de tekst (de stem van de telefoon zelf). Geen
 * geluidsbestanden en geen verzoeken naar buiten. Een browser laat geluid pas toe na een aanraking;
 * `unlock()` hoort daarom bij een klik.
 */
@Injectable()
export class Storyteller {
  private readonly doc = inject(DOCUMENT);
  private readonly window = this.doc.defaultView;
  private context: AudioContext | null = null;
  private queue: Promise<void> = Promise.resolve();
  private destroyed = false;
  private wakeLock: { release(): Promise<void> } | null = null;

  /** Mag deze telefoon al geluid maken? */
  readonly unlocked = signal(false);

  constructor() {
    const onVisible = (): void => {
      if (!this.doc.hidden) {
        void this.keepScreenOn();
        void this.context?.resume();
      }
    };
    this.doc.addEventListener('visibilitychange', onVisible);
    void this.keepScreenOn();
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.doc.removeEventListener('visibilitychange', onVisible);
      void this.wakeLock?.release().catch(() => undefined);
      void this.context?.close().catch(() => undefined);
    });
  }

  unlock(): void {
    void this.keepScreenOn();
    if (this.unlocked()) {
      return;
    }
    const AudioCtor = this.window?.AudioContext;
    try {
      this.context ??= AudioCtor ? new AudioCtor() : null;
      void this.context?.resume();
      // iOS laat de stem pas toe als hij een keer binnen een aanraking iets zei.
      if (this.window?.speechSynthesis) {
        this.window.speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
      }
      this.unlocked.set(true);
    } catch {
      // Zonder geluid blijft de knop staan.
    }
  }

  /** Speelt af na wat er al loopt. */
  say(key: string, text: string, lang: 'nl' | 'en'): Promise<void> {
    this.queue = this.queue.then(async () => {
      if (!this.destroyed) {
        await this.playMotif(motifFor(key));
        await this.speak(text, lang === 'nl' ? 'nl-NL' : 'en-GB');
      }
    });
    return this.queue;
  }

  private async playMotif(name: string): Promise<void> {
    const ctx = this.context;
    const tones = MOTIFS[name];
    if (!ctx || !tones) {
      return;
    }
    let end = 0;
    for (const [frequency, start, duration] of tones) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + start;
      oscillator.type = 'triangle';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.35, at + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.05);
      end = Math.max(end, start + duration);
    }
    await this.wait(end * 1000);
  }

  private async speak(text: string, lang: string): Promise<void> {
    const speech = this.window?.speechSynthesis;
    if (!speech) {
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.95;
    const voice = speech
      .getVoices()
      .find((candidate) => candidate.lang.replace('_', '-').startsWith(lang.slice(0, 2)));
    if (voice) {
      utterance.voice = voice;
    }
    const done = new Promise<void>((resolve) => {
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
    });
    speech.speak(utterance);
    // Sommige telefoons melden het einde nooit.
    await Promise.race([done, this.wait(8000)]);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** Het scherm mag tijdens het spel niet uitvallen, anders is de speler weg. */
  private async keepScreenOn(): Promise<void> {
    try {
      const lock = await this.window?.navigator.wakeLock?.request('screen');
      if (lock && this.destroyed) {
        await lock.release();
      } else if (lock) {
        this.wakeLock = lock;
      }
    } catch {
      // Niet overal mogelijk (bijvoorbeeld bij een bijna lege batterij).
    }
  }
}
