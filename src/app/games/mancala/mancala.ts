import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { GameEventFeed } from '../../core/games/game-event-feed';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';

interface LastMove {
  readonly seat: number;
  readonly pit: number;
  readonly count: number;
  readonly again: boolean;
  /** Hoeveel stenen er geslagen zijn (0 is geen slag). */
  readonly captured: number;
}

/** De kijk op het spel, zoals `Mancala::view()` op de server hem geeft. */
export interface MancalaView {
  /** De twee plaatsen; de eerste heeft bordplek 0 tot en met 6. */
  readonly players: readonly [number, number];
  /** Veertien plekken in de zaairichting: zes kuiltjes en een bak, per speler. */
  readonly board: readonly number[];
  readonly capture: boolean;
  readonly turnSeat: number | null;
  readonly winnerSeat: number | null;
  readonly lastMove: LastMove | null;
}

/** De gebeurtenis van één zet: genoeg om hem steen voor steen te laten zien. */
interface SownEvent extends GameEvent {
  readonly type: 'sown';
  readonly seat: number;
  readonly pit: number;
  readonly before: readonly number[];
  readonly path: readonly number[];
  readonly after: readonly number[];
}

interface Pit {
  /** Plek op het bord (0 tot en met 13). */
  readonly place: number;
  /** Nummer van het kuiltje bij deze speler (0 tot en met 5). */
  readonly pit: number;
  readonly count: number;
  readonly dots: readonly number[];
}

const PITS = [0, 1, 2, 3, 4, 5];
/** Meer stenen tekenen we niet; het getal staat er altijd bij. */
const MAX_DOTS = 12;
/** Een zet duurt ongeveer even lang, hoeveel stenen het ook zijn. */
const MOVE_MS = 1500;
const PAUSE_MS = 500;
/** Bij hooguit zoveel gebeurtenissen is het spel nog maar net begonnen. */
const OPENING_EVENTS = 6;

/**
 * Het bord van Mancala. Tik een kuiltje aan om te zien waar je laatste steen komt, en nog een keer om te
 * zaaien. Zetten (ook die van de bot) worden steen voor steen afgespeeld uit de zetlog.
 */
@Component({
  selector: 'dg-mancala',
  styleUrl: './mancala.scss',
  template: `
    @if (state()) {
      <div class="mancala">
        <p class="mancala__message" aria-live="polite">{{ message() }}</p>

        <div
          #boardElement
          class="board"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.mancala.board')"
        >
          @for (pit of ownPits(); track pit.pit) {
            <button
              type="button"
              class="pit pit--own"
              [style.--pit]="pit.pit"
              [class.pit--selected]="selected() === pit.pit"
              [class.pit--landing]="landing() === pit.place"
              [class.pit--active]="active() === pit.place"
              [disabled]="!canSow(pit)"
              [attr.aria-pressed]="selected() === pit.pit"
              [attr.aria-label]="
                i18n.t('game.mancala.pit.own', { pit: pit.pit + 1, count: pit.count })
              "
              (click)="choose(pit)"
            >
              <span class="pit__count" aria-hidden="true">{{ pit.count }}</span>
              <span class="seeds" aria-hidden="true">
                @for (dot of pit.dots; track dot) {
                  <span class="seed"></span>
                }
              </span>
            </button>
          }

          <div
            class="store store--own"
            role="img"
            [class.pit--landing]="landing() === ownStore()"
            [class.pit--active]="active() === ownStore()"
            [attr.aria-label]="i18n.t('game.mancala.store.own', { count: board()[ownStore()] })"
          >
            <span class="store__name">{{ i18n.t('game.mancala.you') }}</span>
            <span class="store__count">{{ board()[ownStore()] }}</span>
          </div>

          @for (pit of otherPits(); track pit.pit) {
            <div
              class="pit pit--other"
              role="img"
              [style.--pit]="pit.pit"
              [class.pit--landing]="landing() === pit.place"
              [class.pit--active]="active() === pit.place"
              [attr.aria-label]="
                i18n.t('game.mancala.pit.other', {
                  name: otherName(),
                  pit: pit.pit + 1,
                  count: pit.count,
                })
              "
            >
              <span class="pit__count">{{ pit.count }}</span>
              <span class="seeds">
                @for (dot of pit.dots; track dot) {
                  <span class="seed"></span>
                }
              </span>
            </div>
          }

          <div
            class="store store--other"
            role="img"
            [class.pit--active]="active() === otherStore()"
            [attr.aria-label]="
              i18n.t('game.mancala.store.other', {
                name: otherName(),
                count: board()[otherStore()],
              })
            "
          >
            <span class="store__name">{{ otherName() }}</span>
            <span class="store__count">{{ board()[otherStore()] }}</span>
          </div>
        </div>

        <details class="mancala__help">
          <summary>{{ i18n.t('game.mancala.help') }}</summary>
          <p>{{ i18n.t('game.mancala.help.text') }}</p>
          @if (state()?.capture) {
            <p>{{ i18n.t('game.mancala.help.capture') }}</p>
          }
          <p>{{ i18n.t('game.mancala.help.end') }}</p>
        </details>
      </div>
    }
  `,
})
export class Mancala {
  protected readonly i18n = inject(I18n);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly boardElement = viewChild<ElementRef<HTMLElement>>('boardElement');
  private readonly feed = new GameEventFeed();
  private readonly playback = inject(GamePlayback, { optional: true });
  private readonly injector = inject(Injector);
  private destroyed = false;

  protected readonly state = computed(() => this.view() as MancalaView | undefined);
  /** Het bord tijdens het afspelen van een zet; null als er niets afgespeeld wordt. */
  private readonly shown = signal<readonly number[] | null>(null);
  /** De zet die nu afgespeeld wordt. */
  private readonly playing = signal<SownEvent | null>(null);
  /** De plek waar net een steen in viel. */
  protected readonly active = signal<number | null>(null);

  protected readonly board = computed(
    () => this.shown() ?? this.state()?.board ?? Array<number>(14).fill(0),
  );

  /** Welke helft van het bord van jou is. */
  private readonly side = computed(() => (this.state()?.players[1] === this.mySeatNo() ? 1 : 0));
  protected readonly ownStore = computed(() => this.side() * 7 + 6);
  protected readonly otherStore = computed(() => (1 - this.side()) * 7 + 6);
  protected readonly ownPits = computed(() => this.pitsOf(this.side()));
  protected readonly otherPits = computed(() => this.pitsOf(1 - this.side()));
  protected readonly otherName = computed(() =>
    this.nameOf(this.state()?.players[1 - this.side()] ?? -1),
  );

  private readonly myTurn = computed(
    () => !this.disabled() && !this.playing() && this.activeSeats().includes(this.mySeatNo()),
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() =>
    JSON.stringify([this.state()?.board, this.state()?.turnSeat]),
  );

  /** Het gekozen kuiltje; vervalt zodra de stand verandert. */
  protected readonly selected = linkedSignal<string, number | null>({
    source: this.position,
    computation: () => null,
  });

  /** Wat er gebeurt als je het gekozen kuiltje zaait: waar de laatste steen komt en wat je slaat. */
  private readonly preview = computed(() => {
    const pit = this.selected();
    if (pit === null) {
      return null;
    }
    const board = [...this.board()];
    let place = this.side() * 7 + pit;
    let seeds = board[place];
    board[place] = 0;
    while (seeds > 0) {
      place = (place + 1) % 14;
      if (place !== this.otherStore()) {
        board[place]++;
        seeds--;
      }
    }
    const inOwnPit = Math.floor(place / 7) === this.side() && place !== this.ownStore();
    const opposite = inOwnPit ? board[12 - place] : 0;
    const captures = this.state()?.capture && board[place] === 1 && opposite > 0;
    return { place, captured: captures ? opposite + 1 : 0 };
  });
  protected readonly landing = computed(() => this.preview()?.place ?? null);

  protected readonly message = computed(() => {
    const event = this.playing();
    if (event) {
      return event.seat === this.mySeatNo()
        ? this.i18n.t('game.mancala.sowing.you', { pit: event.pit + 1 })
        : this.i18n.t('game.mancala.sowing.other', {
            name: this.nameOf(event.seat),
            pit: event.pit + 1,
          });
    }
    const preview = this.preview();
    if (preview) {
      return `${this.previewText(preview)} ${this.i18n.t('game.mancala.confirm')}`;
    }
    return this.lastMoveText();
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));

    let first = true;
    effect(() => {
      const events = this.events();
      untracked(() => {
        this.feed.receive(events);
        if (first) {
          first = false;
          // Midden in een spel binnengekomen: niet de hele geschiedenis afspelen. Is het spel net
          // begonnen, dan wel: anders zie je de eerste zetten van de ander (of de bot) niet.
          if (events[0]?.type !== 'started' || events.length > OPENING_EVENTS) {
            this.feed.fastForward();
          }
        }
        if (this.feed.pending() > 0 && !this.playing()) {
          void this.playQueue();
        }
      });
    });
  }

  protected canSow(pit: Pit): boolean {
    return this.myTurn() && pit.count > 0;
  }

  protected async choose(pit: Pit): Promise<void> {
    if (!this.canSow(pit)) {
      return;
    }
    if (this.selected() !== pit.pit) {
      this.selected.set(pit.pit);
      return;
    }
    await this.submit()({ type: 'sow', pit: pit.pit });
    // Gelukt: het kuiltje is leeg en uitgeschakeld, dus houd de focus bij het bord. Mislukt: de keuze
    // staat er nog, dus terug naar het kuiltje.
    afterNextRender(
      () => {
        const board = this.boardElement()?.nativeElement;
        const target = this.selected() === pit.pit ? board?.children[pit.pit] : board;
        (target as HTMLElement | undefined)?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Speelt alle wachtende zetten na elkaar af. */
  private async playQueue(): Promise<void> {
    const reduced =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.playback?.set(true);
    for (let event = this.feed.take(); event; event = this.feed.take()) {
      if (event.type === 'sown') {
        await this.playMove(event as SownEvent, reduced);
      }
      if (this.destroyed) {
        return;
      }
    }
    this.playing.set(null);
    this.active.set(null);
    this.shown.set(null);
    this.playback?.set(false);
  }

  private async playMove(event: SownEvent, reduced: boolean): Promise<void> {
    const start = event.path.length > 0 ? this.startOf(event) : 0;
    const board = [...event.before];
    this.playing.set(event);
    this.active.set(start);
    this.shown.set([...board]);
    await sleep(PAUSE_MS);

    if (!reduced) {
      board[start] = 0;
      const step = Math.max(70, Math.min(250, MOVE_MS / event.path.length));
      for (const place of event.path) {
        if (this.destroyed) {
          return;
        }
        board[place]++;
        this.active.set(place);
        this.shown.set([...board]);
        await sleep(step);
      }
      await sleep(PAUSE_MS / 2);
    }
    // Een slag en het opruimen aan het einde.
    this.shown.set(event.after);
    this.active.set(null);
    await sleep(PAUSE_MS);
  }

  private startOf(event: SownEvent): number {
    return (this.state()?.players[1] === event.seat ? 7 : 0) + event.pit;
  }

  private pitsOf(side: number): Pit[] {
    const board = this.board();
    return PITS.map((pit) => {
      const place = side * 7 + pit;
      const count = board[place];
      return {
        place,
        pit,
        count,
        dots: Array.from({ length: Math.min(count, MAX_DOTS) }, (_, index) => index),
      };
    });
  }

  private previewText(preview: { place: number; captured: number }): string {
    if (preview.captured > 0) {
      return this.i18n.t('game.mancala.preview.capture', { count: preview.captured });
    }
    if (preview.place === this.ownStore()) {
      return this.i18n.t('game.mancala.preview.extra');
    }
    const params = { pit: (preview.place % 7) + 1, name: this.otherName() };
    return Math.floor(preview.place / 7) === this.side()
      ? this.i18n.t('game.mancala.preview.own', params)
      : this.i18n.t('game.mancala.preview.other', params);
  }

  private lastMoveText(): string {
    const move = this.state()?.lastMove;
    if (!move) {
      return '';
    }
    const mine = move.seat === this.mySeatNo();
    const name = this.nameOf(move.seat);
    const params = { name, pit: move.pit + 1, count: move.captured };
    const parts = [
      mine
        ? this.i18n.t('game.mancala.sowed.you', params)
        : this.i18n.t('game.mancala.sowed.other', params),
    ];
    if (move.captured > 0) {
      parts.push(
        mine
          ? this.i18n.t('game.mancala.captured.you', params)
          : this.i18n.t('game.mancala.captured.other', params),
      );
    }
    if (move.again && mine) {
      parts.push(this.i18n.t('game.mancala.again'));
    }
    return parts.join(' ');
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
