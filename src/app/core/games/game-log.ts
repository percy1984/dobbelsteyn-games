import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { GameEvent } from '../lobby/lobby.models';

/** Een regel in het log: wat er gebeurde en wanneer (ms, de tijd van de server). */
export interface LogEntry {
  readonly seq: number;
  readonly time: number;
  readonly text: string;
}

/** Zo staat een gebeurtenis in de opslag: zonder tekst, zodat het log meegaat met een andere taal. */
interface StoredEntry {
  readonly seq: number;
  readonly time: number;
  readonly event: GameEvent;
}

const MAX_ENTRIES = 1000;

/**
 * Het log van een spel: elke melding, met de tijd. `GameStage` levert hem per spel en toont hem op een
 * breed scherm; een game vult hem met `logEvents()`. De regels blijven in deze tab bewaard, zodat ze er
 * na verversen nog staan (de server stuurt alleen de laatste gebeurtenissen mee).
 */
@Injectable()
export class GameLog {
  private readonly key = signal<string | null>(null);
  private readonly list = signal<readonly StoredEntry[]>([]);
  private readonly describe = signal<((event: GameEvent) => string) | null>(null);
  /** Oudste eerst, in de taal van nu. Gebeurtenissen zonder tekst staan er niet bij. */
  readonly entries = computed<readonly LogEntry[]>(() => {
    const describe = this.describe();
    return describe
      ? this.list()
          .map(({ seq, time, event }) => ({ seq, time, text: describe(event) }))
          .filter((entry) => entry.text !== '')
      : [];
  });

  constructor() {
    effect(() => {
      const key = this.key();
      const entries = this.list();
      if (key) {
        try {
          sessionStorage.setItem(key, JSON.stringify(entries));
        } catch {
          // Opslag kan geblokkeerd of vol zijn; het log staat dan alleen in het geheugen.
        }
      }
    });
  }

  /** Opent het log van deze lobby, met wat er eerder in deze tab bewaard is. */
  open(code: string): void {
    const key = `dg.log.${code}`;
    if (untracked(this.key) === key) {
      return;
    }
    this.list.set(read(key));
    this.key.set(key);
  }

  /** De game die de teksten levert. */
  describeWith(describe: (event: GameEvent) => string): void {
    this.describe.set(describe);
  }

  /** Voegt een gebeurtenis toe. Dezelfde komt er maar een keer in; een nieuw spel begint leeg. */
  record(event: GameEvent): void {
    const { seq } = event;
    const time = typeof event['time'] === 'number' ? event['time'] : Date.now();
    this.list.update((list) => {
      const known = list.find((entry) => entry.seq === seq);
      if (known?.time === time) {
        return list;
      }
      const last = list.at(-1);
      // Het volgnummer begint opnieuw: een nieuw spel in dezelfde lobby.
      const restarted = known || (last && seq < last.seq && time > last.time);
      return [...(restarted ? [] : list), { seq, time, event }]
        .sort((a, b) => a.seq - b.seq)
        .slice(-MAX_ENTRIES);
    });
  }
}

/**
 * Voor een game: zet elke gebeurtenis die hij afspeelt of overslaat in het log, met de tekst van
 * `describe` (leeg: geen regel). Geef het resultaat aan `GameEventFeed`. Aanroepen in de constructor of
 * bij een veld.
 */
export function logEvents(describe: (event: GameEvent) => string): (event: GameEvent) => void {
  const log = inject(GameLog, { optional: true });
  log?.describeWith(describe);
  return (event) => log?.record(event);
}

function read(key: string): readonly StoredEntry[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? (value as StoredEntry[]) : [];
  } catch {
    return [];
  }
}
