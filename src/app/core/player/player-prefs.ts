import { Service, signal } from '@angular/core';

/** Hoe sterk de bots zijn als je meteen tegen ze speelt. */
export type BotStrength = 'easy' | 'medium' | 'hard';
export const BOT_STRENGTHS: readonly BotStrength[] = ['easy', 'medium', 'hard'];

/** Botniveau (1 tot en met 10) per sterkte. */
export const STRENGTH_LEVEL: Readonly<Record<BotStrength, number>> = {
  easy: 2,
  medium: 5,
  hard: 9,
};

/** Wat dit toestel over de speler onthoudt: de naam en de gekozen sterkte van de bots. */
@Service()
export class PlayerPrefs {
  readonly name = signal(read('dg.name') ?? '');
  readonly strength = signal<BotStrength>(
    BOT_STRENGTHS.find((strength) => strength === read('dg.bots')) ?? 'medium',
  );

  setName(name: string): void {
    this.name.set(name.trim());
    write('dg.name', name.trim());
  }

  setStrength(strength: BotStrength): void {
    this.strength.set(strength);
    write('dg.bots', strength);
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Zonder opslag (privévenster) onthouden we het alleen zolang de pagina open blijft.
  }
}
