import { DestroyRef, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { GameEventFeed } from '../../core/games/game-event-feed';
import { logEvents } from '../../core/games/game-log';
import { GamePlayback } from '../../core/games/game-playback';
import { GameEvent } from '../../core/lobby/lobby.models';

/**
 * Speelt de zetlog af op een "tafel": het deel van de stand dat in beeld is. De view van de server
 * loopt daarop voor, want bots spelen meteen door. Zolang er iets wordt afgespeeld toont `table()`
 * de stand van dat moment, daarna weer de stand van de server.
 *
 * Aanmaken in de constructor of een veld van een component. `play` past de tafel aan met `update()`
 * en wacht met `pause()`.
 */
export class TablePlayback<T> {
  private readonly gamePlayback = inject(GamePlayback, { optional: true });
  private readonly feed: GameEventFeed;
  private readonly shown = signal<T | null>(null);
  private remembered: T;
  private destroyed = false;

  readonly table = computed(() => this.shown() ?? this.current());
  readonly playing = computed(() => this.shown() !== null);

  constructor(
    events: Signal<readonly GameEvent[]>,
    private readonly current: Signal<T>,
    private readonly play: (event: GameEvent, isLast: boolean) => Promise<void>,
    private readonly done: (before: T, after: T) => void = () => undefined,
    /** De melding bij een gebeurtenis, voor het log naast het spel. */
    describe?: (event: GameEvent) => string,
  ) {
    this.feed = new GameEventFeed(describe && logEvents(describe));
    // Inputs zijn hier nog niet gezet; het effect vult dit bij de eerste keer.
    this.remembered = undefined as T;
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));

    let first = true;
    effect(() => {
      const list = events();
      untracked(() => {
        this.feed.receive(list);
        if (first) {
          // Bij binnenkomst telt alleen de stand van nu.
          first = false;
          this.feed.fastForward();
          this.remembered = this.current();
        } else if (this.shown() === null) {
          if (this.feed.pending() > 0) {
            void this.playQueue();
          } else {
            this.remembered = this.current();
          }
        }
      });
    });
  }

  /** Past de getoonde tafel aan; alleen tijdens het afspelen. */
  update(change: (table: T) => T): void {
    this.shown.update((table) => (table === null ? null : change(table)));
  }

  /**
   * Wacht even, zodat de speler de zet kan volgen. Staat er veel in de wachtrij (bots spelen een heel
   * spel uit als jij eruit ligt), dan gaat het sneller; de laatste zetten zijn weer goed te volgen.
   */
  pause(ms: number): Promise<void> {
    const pace = this.pace();
    return this.destroyed
      ? Promise.resolve()
      : new Promise((resolve) => setTimeout(resolve, ms * pace));
  }

  /** Hoeveel van de gewone tijd een zet nu krijgt; minder dan 1 als er veel wacht. */
  pace(): number {
    const pending = this.feed.pending();
    return pending > 60 ? 0.1 : pending > 30 ? 0.35 : 1;
  }

  private async playQueue(): Promise<void> {
    const before = this.remembered;
    this.gamePlayback?.set(true);
    this.shown.set(before);
    for (let event = this.feed.take(); event; event = this.feed.take()) {
      await this.play(event, this.feed.pending() === 0);
      if (this.destroyed) {
        return;
      }
    }
    this.shown.set(null);
    this.remembered = this.current();
    this.gamePlayback?.set(false);
    this.done(before, this.remembered);
  }
}
