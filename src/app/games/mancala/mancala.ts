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
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';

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
  readonly again: boolean;
  readonly captured: number;
}

interface Pit {
  /** Plek op het bord (0 tot en met 13). */
  readonly place: number;
  /** Nummer van het kuiltje bij deze speler (0 tot en met 5). */
  readonly pit: number;
  readonly count: number;
  readonly dots: readonly Seed[];
}

/** Een glazen steen in een kuil: plek in procenten, draaiing en kleur. */
interface Seed {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly color: string;
}

/** De stenen in de hand tijdens het zaaien, en boven welke plek die hand hangt. */
interface Hand {
  readonly x: number;
  readonly y: number;
  readonly seeds: readonly Seed[];
}

const PITS = [0, 1, 2, 3, 4, 5];
/** Meer stenen tekenen we niet; het getal staat er altijd bij. */
const MAX_DOTS = 20;
const MAX_STORE_DOTS = 36;
/** Robijn, saffier, smaragd, barnsteen, amethist en aquamarijn. */
const GLASS = ['#ff3d4f', '#3f7bff', '#1fc46b', '#ffb01f', '#b45cff', '#22d3e0'];
/** Zo ver draait elke volgende steen door: dan liggen ze dicht opeen zonder rijtjes. */
const GOLDEN_ANGLE = 2.39996;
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
  imports: [Avatar],
  styleUrl: './mancala.scss',
  template: `
    @if (state()) {
      <div class="mancala" [class.mancala--done]="result() && !playing()">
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
              [attr.data-place]="pit.place"
              [class.pit--selected]="selected() === pit.pit"
              [class.pit--path]="path().has(pit.place)"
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
                @for (dot of pit.dots; track dot.id) {
                  <span
                    class="seed"
                    [style.left.%]="dot.x"
                    [style.top.%]="dot.y"
                    [style.--turn.deg]="dot.turn"
                    [style.--glass]="dot.color"
                  ></span>
                }
              </span>
            </button>
          }

          <div
            class="store store--own"
            role="img"
            [attr.data-place]="ownStore()"
            [class.store--turn]="turnSeat() === ownSeat()?.seatNo"
            [class.pit--path]="path().has(ownStore())"
            [class.pit--landing]="landing() === ownStore()"
            [class.pit--active]="active() === ownStore()"
            [attr.aria-label]="i18n.t('game.mancala.store.own', { count: board()[ownStore()] })"
          >
            <span class="store__owner">
              @if (ownSeat(); as seat) {
                <dg-avatar [name]="seat.name" [bot]="seat.kind === 'bot'" [seat]="seat.seatNo" />
              }
              <span class="store__name">{{ i18n.t('game.mancala.you') }}</span>
            </span>
            <span class="seeds">
              @for (dot of ownStoreSeeds(); track dot.id) {
                <span
                  class="seed"
                  [style.left.%]="dot.x"
                  [style.top.%]="dot.y"
                  [style.--turn.deg]="dot.turn"
                  [style.--glass]="dot.color"
                ></span>
              }
            </span>
            <span class="store__count">{{ board()[ownStore()] }}</span>
          </div>

          @for (pit of otherPits(); track pit.pit) {
            <div
              class="pit pit--other"
              role="img"
              [style.--pit]="pit.pit"
              [attr.data-place]="pit.place"
              [class.pit--path]="path().has(pit.place)"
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
                @for (dot of pit.dots; track dot.id) {
                  <span
                    class="seed"
                    [style.left.%]="dot.x"
                    [style.top.%]="dot.y"
                    [style.--turn.deg]="dot.turn"
                    [style.--glass]="dot.color"
                  ></span>
                }
              </span>
            </div>
          }

          <div
            class="store store--other"
            role="img"
            [attr.data-place]="otherStore()"
            [class.store--turn]="turnSeat() === otherSeat()?.seatNo"
            [class.pit--path]="path().has(otherStore())"
            [class.pit--active]="active() === otherStore()"
            [attr.aria-label]="
              i18n.t('game.mancala.store.other', {
                name: otherName(),
                count: board()[otherStore()],
              })
            "
          >
            <span class="store__owner">
              @if (otherSeat(); as seat) {
                <dg-avatar [name]="seat.name" [bot]="seat.kind === 'bot'" [seat]="seat.seatNo" />
              }
              <span class="store__name">{{ otherName() }}</span>
            </span>
            <span class="seeds">
              @for (dot of otherStoreSeeds(); track dot.id) {
                <span
                  class="seed"
                  [style.left.%]="dot.x"
                  [style.top.%]="dot.y"
                  [style.--turn.deg]="dot.turn"
                  [style.--glass]="dot.color"
                ></span>
              }
            </span>
            <span class="store__count">{{ board()[otherStore()] }}</span>
          </div>

          @if (hand(); as hand) {
            <span
              class="hand"
              aria-hidden="true"
              [style.transform]="'translate(' + hand.x + 'px, ' + hand.y + 'px)'"
            >
              <span class="hand__seeds seeds">
                @for (dot of hand.seeds; track dot.id) {
                  <span
                    class="seed"
                    [style.left.%]="dot.x"
                    [style.top.%]="dot.y"
                    [style.--glass]="dot.color"
                  ></span>
                }
              </span>
            </span>
          }
          @for (toast of toasts(); track toast.id) {
            <strong
              class="toast"
              aria-hidden="true"
              [class.toast--mine]="toast.mine"
              [class.toast--capture]="toast.capture"
              >{{ toast.text }}</strong
            >
          }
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
  private readonly fx = inject(Fx);
  private readonly feed = new GameEventFeed();
  private readonly playback = inject(GamePlayback, { optional: true });
  private readonly injector = inject(Injector);
  private destroyed = false;

  protected readonly state = computed(() => this.view() as MancalaView | undefined);
  /** Het bord tijdens het afspelen van een zet; null als er niets afgespeeld wordt. */
  private readonly shown = signal<readonly number[] | null>(null);
  /** De zet die nu afgespeeld wordt. */
  protected readonly playing = signal<SownEvent | null>(null);
  /** De plek waar net een steen in viel. */
  protected readonly active = signal<number | null>(null);

  protected readonly hand = signal<Hand | null>(null);
  /** Een groot moment op het bord: een slag of nog een beurt. Dooft vanzelf uit. */
  protected readonly toasts = signal<
    readonly { id: number; text: string; mine: boolean; capture: boolean }[]
  >([]);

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

  protected readonly ownSeat = computed(() => this.seatOf(this.state()?.players[this.side()]));
  protected readonly otherSeat = computed(() =>
    this.seatOf(this.state()?.players[1 - this.side()]),
  );
  protected readonly ownStoreSeeds = computed(() => this.storeSeeds(this.ownStore()));
  protected readonly otherStoreSeeds = computed(() => this.storeSeeds(this.otherStore()));
  protected readonly turnSeat = computed(() =>
    this.result() ? null : (this.playing()?.seat ?? this.state()?.turnSeat ?? null),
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
    const path = new Set<number>();
    while (seeds > 0) {
      place = (place + 1) % 14;
      if (place !== this.otherStore()) {
        board[place]++;
        path.add(place);
        seeds--;
      }
    }
    const inOwnPit = Math.floor(place / 7) === this.side() && place !== this.ownStore();
    const opposite = inOwnPit ? board[12 - place] : 0;
    const captures = this.state()?.capture && board[place] === 1 && opposite > 0;
    return { place, path, captured: captures ? opposite + 1 : 0 };
  });
  /** Waar er een steen in valt als je zaait. */
  protected readonly path = computed(() => this.preview()?.path ?? new Set<number>());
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
    this.hand.set(null);
    this.shown.set(null);
    this.playback?.set(false);
  }

  private async playMove(event: SownEvent, reduced: boolean): Promise<void> {
    const start = event.path.length > 0 ? this.startOf(event) : 0;
    const board = [...event.before];
    this.playing.set(event);
    this.active.set(start);
    this.shown.set([...board]);
    this.fx.play('pop');
    await sleep(PAUSE_MS);

    if (!reduced) {
      board[start] = 0;
      const colors = seedsIn(start, event.path.length, MAX_DOTS);
      const step = Math.max(70, Math.min(250, MOVE_MS / event.path.length));
      for (const [index, place] of event.path.entries()) {
        if (this.destroyed) {
          return;
        }
        board[place]++;
        this.active.set(place);
        this.shown.set([...board]);
        this.moveHand(place, colors.slice(index + 1));
        this.fx.play(place % 7 === 6 ? 'coin' : 'place');
        await sleep(step);
      }
      this.hand.set(null);
      await sleep(PAUSE_MS / 2);
    }
    // Een slag en het opruimen aan het einde.
    this.shown.set(event.after);
    this.active.set(null);
    this.celebrate(event);
    await sleep(PAUSE_MS);
  }

  /** De hand hangt boven de kuil waar hij net een steen in liet vallen. */
  private moveHand(place: number, seeds: readonly Seed[]): void {
    const target = this.boardElement()?.nativeElement.querySelector<HTMLElement>(
      `[data-place="${place}"]`,
    );
    this.hand.set(
      target && seeds.length > 0
        ? {
            x: target.offsetLeft + target.offsetWidth / 2,
            y: target.offsetTop + target.offsetHeight / 2,
            seeds,
          }
        : null,
    );
  }

  private celebrate(event: SownEvent): void {
    if (event.captured > 0) {
      this.fx.play('magic');
    }
    const text =
      event.captured > 0
        ? `+${event.captured}`
        : event.again
          ? this.i18n.t('game.mancala.toast.again')
          : null;
    this.toasts.set(
      text === null
        ? []
        : [
            {
              id: event.seq,
              text,
              mine: event.seat === this.mySeatNo(),
              capture: event.captured > 0,
            },
          ],
    );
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
        dots: seedsIn(place, count, MAX_DOTS),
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

  private storeSeeds(place: number): readonly Seed[] {
    return seedsIn(place, this.board()[place], MAX_STORE_DOTS);
  }

  private seatOf(seatNo: number | undefined): SeatView | undefined {
    return this.seats().find((seat) => seat.seatNo === seatNo);
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }
}

/**
 * De stenen in een kuil: van het midden naar buiten, en wat niet meer past komt er bovenop te liggen.
 * Steen nummer zoveel ligt altijd op dezelfde plek, dus een nieuwe steen valt erbij zonder dat de rest
 * verspringt.
 */
function seedsIn(place: number, count: number, max: number): Seed[] {
  const layer = Math.ceil(max * 0.45);
  return Array.from({ length: Math.min(count, max) }, (_, index) => {
    const spot = index % layer;
    const radius = Math.sqrt((spot + 0.45) / layer) * (index < layer ? 37 : 24);
    const angle = spot * GOLDEN_ANGLE + place * 1.7 + (index < layer ? 0 : 1);
    return {
      id: index,
      x: Math.round(50 + Math.cos(angle) * radius),
      y: Math.round(50 + Math.sin(angle) * radius),
      turn: (index * 47 + place * 31) % 60,
      color: GLASS[(index * 5 + place * 3 + (index >> 2)) % GLASS.length],
    };
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
