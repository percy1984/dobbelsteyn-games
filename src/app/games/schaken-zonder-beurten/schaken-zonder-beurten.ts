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
} from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';
import { Modal } from '../../shared/modal/modal';
import { shake } from '../chess/board-fx';
import { ChessPiece } from '../chess/chess-piece';
import { PieceColor, PieceKind, boardSquares } from '../chess/chess.models';
import {
  Standing,
  Track,
  positionAt,
  progressAt,
  restAt,
  standingAt,
  targetsOf,
} from './live-board';

/** De kijk op het spel, zoals `LiveChess::viewAt()` op de server hem geeft. */
export interface LiveChessView {
  readonly speed: {
    readonly step: number;
    readonly jump: number;
    readonly rest: number;
    readonly quiet: number;
  };
  readonly white: number;
  readonly black: number;
  readonly clock: {
    /** De speltijd toen de server antwoordde. */
    readonly time: number;
    readonly running: boolean;
    /** Over hoeveel milliseconden de klok gaat lopen, of null. */
    readonly resumeIn: number | null;
    readonly waitFor: number | null;
  };
  readonly pieces: readonly Track[];
  /** Wat wit en zwart kwijt zijn. */
  readonly captured: readonly [readonly PieceKind[], readonly PieceKind[]];
  readonly drawAt: number;
  readonly end: {
    readonly reason: 'king' | 'bothKings' | 'onlyKings' | 'quiet' | 'resigned';
    readonly winner: number | null;
  } | null;
}

const KEY = 'game.schaken-zonder-beurten.';
const VALUE: Readonly<Record<PieceKind, number>> = { k: 6, q: 5, r: 4, b: 3, n: 2, p: 1 };
/** Zo vaak kijken we opnieuw welke velden bezet zijn; de stukken zelf schuiven met elk beeldje mee. */
const LOOK_MS = 80;
/** Vanaf hoeveel tijd voor het einde de waarschuwing voor remise er staat. */
const QUIET_WARNING_MS = 30_000;
/** Zo ver moet je vinger bewegen voordat het stuk meegaat. */
const DRAG_PX = 8;

/**
 * Het bord van Schaken zonder beurten. De server rekent alles uit en stuurt van elk stuk de baan mee;
 * dit scherm speelt die banen af op de klok van de server.
 */
@Component({
  selector: 'dg-schaken-zonder-beurten',
  imports: [Avatar, ChessPiece, Modal],
  styleUrls: ['../chess/chess-board.scss', './schaken-zonder-beurten.scss'],
  template: `
    @if (state(); as state) {
      <div class="chess">
        <div class="bar">
          <button type="button" class="bar__help" (click)="helpOpen.set(true)">
            <span aria-hidden="true">?</span>
            <span class="sr-only">{{ text('help') }}</span>
          </button>
          <p class="message" aria-hidden="true">{{ message() }}</p>
        </div>
        <p class="sr-only" aria-live="polite">{{ status() }}</p>
        <p class="sr-only" aria-live="polite">{{ news() }}</p>

        @for (player of players(); track player.color) {
          <div class="player" [class.player--mine]="$index === 1">
            <span class="player__face" aria-hidden="true">
              <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
              <dg-chess-piece
                class="player__color player__color--{{ player.color }}"
                kind="k"
                [color]="player.color"
              />
            </span>
            <span class="player__name">{{ player.name }}</span>
            <span class="sr-only">{{ player.spoken }}</span>
            <span class="player__captured" aria-hidden="true">
              @for (piece of player.captured; track $index) {
                <dg-chess-piece [kind]="piece" [color]="player.color === 'w' ? 'b' : 'w'" />
              }
            </span>
          </div>
        }

        <div
          class="board"
          role="group"
          [attr.aria-label]="i18n.t('game.vechtschaak.board')"
          (keydown)="moveFocus($event)"
          (pointerdown)="startDrag($event)"
          (pointermove)="dragTo($event)"
          (pointerup)="endDrag($event)"
          (pointercancel)="drag = null"
        >
          <div class="squares">
            @for (square of squares(); track square.name) {
              <button
                type="button"
                class="square"
                [class.square--dark]="square.dark"
                [class.square--selected]="square.selected"
                [class.square--target]="square.target && !square.own"
                [class.square--capture]="square.target && square.occupied"
                [class.square--pending]="square.name === pending()"
                [attr.data-square]="square.name"
                [attr.data-rank]="square.rank"
                [attr.data-file]="square.file"
                [attr.aria-pressed]="square.selected ? 'true' : null"
                [attr.tabindex]="square.name === focused() ? 0 : -1"
                (focus)="focused.set(square.name)"
                (click)="choose(square.name, $event.shiftKey)"
              >
                <span class="sr-only">{{ square.label }}</span>
              </button>
            }
          </div>
          @for (piece of pieces(); track piece.id) {
            <div
              class="piece"
              [class.piece--held]="piece.held"
              [attr.data-piece]="piece.id"
              aria-hidden="true"
            >
              <span class="trail"></span>
              <dg-chess-piece [kind]="piece.kind" [color]="piece.color" />
              <span class="rest"></span>
            </div>
          }
          @if (countdown(); as seconds) {
            @for (second of [seconds]; track second) {
              <p class="countdown" aria-hidden="true">
                <span>{{ second }}</span>
              </p>
            }
          }
        </div>

        <div class="actions">
          @if (!state.end) {
            @if (resigning()) {
              <button type="button" class="button button--danger" data-resign (click)="resign()">
                {{ i18n.t('game.vechtschaak.resign.yes') }}
              </button>
              <button type="button" class="button button--secondary" (click)="askResign(false)">
                {{ i18n.t('game.vechtschaak.resign.no') }}
              </button>
            } @else {
              <button
                type="button"
                class="button button--secondary"
                data-resign
                (click)="askResign(true)"
              >
                {{ i18n.t('game.vechtschaak.resign') }}
              </button>
            }
          }
          @if (quietSeconds(); as seconds) {
            <p class="quiet">{{ text('quiet', { seconds }) }}</p>
          }
        </div>

        <dg-modal [title]="text('help')" [open]="helpOpen()" (closed)="helpOpen.set(false)">
          <p>{{ text('help.basic', times()) }}</p>
          <p>{{ text('help.capture') }}</p>
          <p>{{ text('help.end', times()) }}</p>
          <p>{{ text('help.keys') }}</p>
        </dg-modal>
      </div>
    }
  `,
})
export class SchakenZonderBeurten {
  protected readonly i18n = inject(I18n);

  // De inputs van het spelcontract (zie `GameComponentInputs`). `disabled` staat ook aan zolang er een
  // zet onderweg is; hier mag je dan gewoon verder met een ander stuk, dus die gebruiken we niet.
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly fx = inject(Fx);

  protected readonly helpOpen = signal(false);
  protected readonly resigning = signal(false);
  /** Het veld waar een stuk heen gaat zolang de server nog niet geantwoord heeft. */
  protected readonly pending = signal<string | null>(null);
  private readonly selectedId = signal<number | null>(null);
  protected drag: {
    readonly pointer: number;
    readonly from: string;
    readonly startX: number;
    readonly startY: number;
    /** Hoe ver het stuk met je vinger mee is, in pixels; null zolang het nog een tik kan zijn. */
    offset: readonly [number, number] | null;
  } | null = null;
  private dragged = false;

  protected readonly state = computed(() => this.view() as LiveChessView | undefined);
  protected readonly side = computed<PieceColor>(() =>
    this.state()?.black === this.mySeatNo() ? 'b' : 'w',
  );

  /** Het verschil tussen de speltijd en de klok van deze browser. */
  private offset = 0;
  private wasRunning = false;
  /** De speltijd van nu, bijgewerkt om de `LOOK_MS`. */
  private readonly time = signal(0);
  protected readonly countdown = signal<number | null>(null);
  private resumeAt: number | null = null;
  /** Waar elk stuk nu getekend staat, om kleine sprongen na een antwoord glad te strijken. */
  /** De stukken die dit scherm heeft zien staan: alleen die kunnen met een klap verdwijnen. */
  private readonly alive = new Set<number>();
  private readonly drawn = new Map<number, readonly [number, number]>();

  protected readonly focused = linkedSignal<PieceColor, string>({
    source: this.side,
    computation: (side) => (side === 'w' ? 'e2' : 'e7'),
  });

  private readonly standing = computed(() => standingAt(this.state()?.pieces ?? [], this.time()));
  private readonly selected = computed(() =>
    this.standing().find((piece) => piece.id === this.selectedId() && !piece.moving),
  );
  private readonly targets = computed(() => {
    const selected = this.selected();
    return selected && !this.state()?.end ? targetsOf(selected, this.standing()) : [];
  });

  protected readonly pieces = computed(() => {
    const kinds = new Map(this.standing().map((piece) => [piece.id, piece.kind]));
    const held = this.selected()?.id;
    return (this.state()?.pieces ?? []).map(({ id, color, kind }) => ({
      id,
      held: id === held,
      color,
      kind: kinds.get(id) ?? kind,
    }));
  });

  protected readonly squares = computed(() => {
    const bySquare = new Map<string | null, Standing>();
    for (const piece of this.standing()) {
      bySquare.set(piece.square, piece);
    }
    const selected = this.selected()?.square;
    const targets = this.targets();
    return boardSquares(this.side()).map((name, index) => {
      const piece = bySquare.get(name);
      const target = targets.includes(name);
      const notes = [
        name,
        piece ? this.fullName(piece) : this.i18n.t('game.vechtschaak.empty'),
        ...(piece?.moving ? [this.text('moving')] : []),
        ...(piece && !piece.moving && !piece.ready ? [this.text('resting')] : []),
        ...(target ? [this.i18n.t('game.vechtschaak.target')] : []),
      ];
      return {
        name,
        rank: index % 8 === 0 ? name[1] : null,
        file: index >= 56 ? name[0] : null,
        dark: (name.charCodeAt(0) + Number(name[1])) % 2 === 0,
        selected: name === selected,
        target,
        occupied: !!piece,
        // Met een tik kies je dat eigen stuk; een ring eromheen zou iets anders beloven.
        own: piece?.color === this.side() && !piece.moving,
        label: notes.join(', '),
      };
    });
  });

  protected readonly players = computed(() => {
    const state = this.state();
    const list = (['w', 'b'] as const).map((color, index) => {
      const captured = [...(state?.captured[1 - index] ?? [])].sort((a, b) => VALUE[b] - VALUE[a]);
      const taken = captured.map((kind) => this.pieceName(kind)).join(', ');
      const seat = (color === 'w' ? state?.white : state?.black) ?? -1;
      const who = this.seats().find((other) => other.seatNo === seat);
      return {
        color,
        seat,
        name: who?.name ?? '',
        bot: who?.kind === 'bot',
        captured,
        spoken: this.i18n.t(
          taken ? 'game.vechtschaak.player.captured' : 'game.vechtschaak.player',
          { color: this.i18n.t(`chess.color.${color}`), taken },
        ),
      };
    });
    return this.side() === 'w' ? list.reverse() : list;
  });

  protected readonly quietSeconds = computed(() => {
    const state = this.state();
    const left = (state?.drawAt ?? 0) - this.time();
    return state && !state.end && left <= QUIET_WARNING_MS
      ? Math.max(1, Math.ceil(left / 1000))
      : null;
  });

  /** De tijden voor de uitleg, in seconden (`quiet` in minuten). */
  protected readonly times = computed(() => {
    const speed = this.state()?.speed ?? { step: 0, jump: 0, rest: 0, quiet: 0 };
    const seconds = (ms: number): string => (ms / 1000).toLocaleString(this.i18n.lang());
    return {
      step: seconds(speed.step),
      jump: seconds(speed.jump),
      rest: seconds(speed.rest),
      quiet: speed.quiet / 60_000,
    };
  });

  /** De laatste slag of promotie, vanaf het moment dat dit scherm open is. */
  private readonly lastEvent = computed(() =>
    this.events()
      .filter((event) => event.type !== 'ended' && event.seq > this.firstSeq())
      .at(-1),
  );
  private readonly firstSeq = signal(Infinity);
  private readonly notReady = signal(false);

  protected readonly status = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    if (state.end) {
      const loser = state.end.winner === state.white ? state.black : state.white;
      return this.text(`end.${state.end.reason}`, { name: this.nameOf(loser) });
    }
    if (this.resigning()) {
      return this.i18n.t('game.vechtschaak.resign.ask');
    }
    if (state.clock.waitFor !== null) {
      return this.text('waiting', { name: this.nameOf(state.clock.waitFor) });
    }
    if (this.countdown() !== null) {
      return this.text('begin');
    }
    if (this.notReady()) {
      return this.text('notReady');
    }
    if (this.selected()) {
      return this.text('target');
    }
    return this.text('choose');
  });
  /** In de balk staat de laatste gebeurtenis, zolang er niets te kiezen is. */
  protected readonly message = computed(() => {
    const event = this.lastEvent();
    const status = this.status();
    return event && status === this.text('choose') ? this.describe(event) : status;
  });
  /** Alles wat er sinds het vorige antwoord gebeurde, voor schermlezers. */
  protected readonly news = signal('');
  private heard = Infinity;
  private departed: ReadonlySet<number> = new Set();

  constructor() {
    effect(() => {
      const seq = this.events().at(-1)?.seq ?? 0;
      untracked(() => this.firstSeq.update((first) => Math.min(first, seq)));
    });
    effect(() => {
      const state = this.state();
      if (state) {
        untracked(() => {
          this.setClock(state.clock);
          this.tellNews(state);
        });
      }
    });

    let frame = 0;
    let looked = -Infinity;
    const loop = (): void => {
      const now = performance.now();
      if (now - looked >= LOOK_MS) {
        looked = now;
        this.look();
      }
      this.draw();
      frame = requestAnimationFrame(loop);
    };
    afterNextRender(() => (frame = requestAnimationFrame(loop)));
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(frame));
  }

  private describe(event: GameEvent): string {
    const key = event.type === 'promoted' ? 'promoted' : event['own'] ? 'own' : 'captured';
    return this.text(`event.${key}`, {
      name: this.nameOf(event['seat'] as number),
      to: event['square'] as string,
      piece: event['piece'] ? this.pieceName(event['piece'] as PieceKind) : '',
      victim: event['captured'] ? this.pieceName(event['captured'] as PieceKind) : '',
    });
  }

  /** Vat voor schermlezers samen wat er nieuw is: slagen, en stukken van de ander die vertrekken. */
  private tellNews(state: LiveChessView): void {
    const events = this.events();
    const fresh = events.filter((event) => event.seq > this.heard && event.type !== 'ended');
    this.heard = events.at(-1)?.seq ?? 0;
    const moving = state.pieces.filter(
      (piece) => piece.color !== this.side() && progressAt(piece, state.clock.time) !== null,
    );
    const left = moving.filter((piece) => !this.departed.has(piece.id));
    this.departed = new Set(moving.map((piece) => piece.id));
    const name = this.nameOf(this.side() === 'w' ? state.black : state.white);
    const lines = [
      ...fresh.map((event) => this.describe(event)),
      ...left.map((piece) =>
        this.text('event.left', { name, piece: this.pieceName(piece.kind), from: piece.square }),
      ),
    ];
    if (lines.length > 0) {
      this.news.set(lines.join('. '));
    }
  }

  private setClock(clock: LiveChessView['clock']): void {
    const now = performance.now();
    const offset = clock.time - now;
    // Een antwoord is altijd iets te laat; het snelste antwoord zit het dichtst bij de echte klok.
    this.offset = clock.running && this.wasRunning ? Math.max(this.offset, offset) : offset;
    this.wasRunning = clock.running;
    this.resumeAt = clock.resumeIn === null ? null : now + clock.resumeIn;
    this.look();
  }

  /** De speltijd van dit moment. Na het aftellen loopt de klok vast door, ook als de server dat nog niet meldde. */
  private now(): number {
    const clock = this.state()?.clock;
    if (!clock) {
      return 0;
    }
    const now = performance.now();
    return clock.running
      ? now + this.offset
      : clock.time + (this.resumeAt === null ? 0 : Math.max(0, now - this.resumeAt));
  }

  private look(): void {
    this.time.set(this.now());
    const left = this.resumeAt === null ? 0 : this.resumeAt - performance.now();
    const before = this.countdown();
    const count = left > 0 ? Math.ceil(left / 1000) : null;
    this.countdown.set(count);
    if (count !== before) {
      this.fx.play(count === null ? 'go' : 'tick');
    }
    if (this.notReady() && (this.selected()?.ready ?? true)) {
      this.notReady.set(false);
    }
  }

  /** Zet de stukken op hun plek. Rechtstreeks in de DOM, want dit gebeurt bij elk beeldje. */
  private draw(): void {
    const tracks = this.state()?.pieces ?? [];
    const time = this.now();
    const flip = this.side() === 'b';
    for (const element of this.host.querySelectorAll<HTMLElement>('[data-piece]')) {
      const id = Number(element.dataset['piece']);
      const track = tracks.find((candidate) => candidate.id === id);
      if (!track) {
        continue;
      }
      const goal = positionAt(track, time);
      const from = this.drawn.get(id) ?? goal;
      const jump = Math.hypot(goal[0] - from[0], goal[1] - from[1]);
      const [column, row] =
        jump > 0.15
          ? [from[0] + (goal[0] - from[0]) * 0.3, from[1] + (goal[1] - from[1]) * 0.3]
          : goal;
      this.drawn.set(id, [column, row]);

      const drag = this.drag;
      const dragging =
        drag?.offset && id === this.selectedId() && track.square === drag.from ? drag.offset : null;
      element.style.setProperty('--dx', `${dragging?.[0] ?? 0}px`);
      element.style.setProperty('--dy', `${dragging?.[1] ?? 0}px`);

      const progress = progressAt(track, time);
      const rest = progress === null ? restAt(track, time) : 1;
      const { style, classList } = element;
      style.translate = `${(flip ? 7 - column : column) * 100}% ${(flip ? row : 7 - row) * 100}%`;
      style.setProperty('--rest', rest.toFixed(3));
      // Een paard springt over de rest heen.
      style.setProperty(
        '--hop',
        track.kind === 'n' && progress !== null ? Math.sin(progress * Math.PI).toFixed(3) : '0',
      );
      const first = track.frames[0];
      const last = track.frames.at(-1);
      if (progress !== null && first && last) {
        // Waar de snelheidsstrepen heen wijzen: van het doel af.
        const angle = Math.atan2(first[2] - last[2], last[1] - first[1]) + (flip ? Math.PI : 0);
        style.setProperty('--angle', `${angle.toFixed(3)}rad`);
      }
      const gone = track.goneAt !== null && time >= track.goneAt;
      const moving = progress !== null;
      if (!gone && !moving && classList.contains('piece--moving')) {
        this.fx.play('place');
      }
      if (gone && this.alive.delete(id)) {
        this.fx.play('boom');
        shake(element.parentElement);
      } else if (!gone) {
        this.alive.add(id);
      }
      classList.toggle('piece--resting', rest < 1);
      classList.toggle('piece--moving', moving);
      classList.toggle('piece--gone', gone);
    }
  }

  protected text(key: string, params: Record<string, string | number> = {}): string {
    return this.i18n.t(`${KEY}${key}` as TranslationKey, params);
  }

  private pieceName(kind: PieceKind): string {
    return this.i18n.t(`chess.piece.${kind}`);
  }

  private fullName(piece: Standing): string {
    return this.i18n.t('chess.piece.full', {
      piece: this.pieceName(piece.kind),
      color: this.i18n.t(`chess.color.${piece.color}`),
    });
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  private ownOn(square: string): Standing | undefined {
    return this.standing().find(
      (piece) => piece.square === square && piece.color === this.side() && !piece.moving,
    );
  }

  /** Een tik op een veld. Met `force` gaat het gekozen stuk ook naar een veld waar nog een eigen stuk staat. */
  protected choose(square: string, force: boolean): void {
    if (this.dragged) {
      // De klik die de browser na het slepen nog stuurt.
      this.dragged = false;
      return;
    }
    if (this.state()?.end) {
      return;
    }
    this.look();
    const own = this.ownOn(square);
    if (this.targets().includes(square) && (!own || force)) {
      void this.order(square);
      return;
    }
    this.notReady.set(false);
    this.selectedId.set(own && own.id !== this.selectedId() ? own.id : null);
  }

  private async order(to: string): Promise<void> {
    const piece = this.selected();
    const clock = this.state()?.clock;
    const running = clock?.running || (this.resumeAt !== null && this.countdown() === null);
    if (!piece || !running) {
      // Met de klok stil blijft je keuze staan.
      return;
    }
    if (!piece.ready) {
      this.notReady.set(true);
      return;
    }
    this.selectedId.set(null);
    this.pending.set(to);
    this.fx.play('tap');
    await this.submit()({ type: 'order', piece: piece.id, to });
    this.pending.update((pending) => (pending === to ? null : pending));
  }

  protected startDrag(event: PointerEvent): void {
    this.dragged = false;
    const from = squareOf(event.target);
    this.drag = from
      ? {
          pointer: event.pointerId,
          from,
          startX: event.clientX,
          startY: event.clientY,
          offset: null,
        }
      : null;
  }

  /** Het stuk hangt aan je vinger, en je ziet meteen waar het heen mag. */
  protected dragTo(event: PointerEvent): void {
    const drag = this.drag;
    if (drag?.pointer !== event.pointerId || this.state()?.end) {
      return;
    }
    const x = event.clientX - drag.startX;
    const y = event.clientY - drag.startY;
    if (drag.offset === null) {
      const own = Math.hypot(x, y) > DRAG_PX ? this.ownOn(drag.from) : undefined;
      if (!own) {
        return;
      }
      this.selectedId.set(own.id);
    }
    drag.offset = [x, y];
  }

  protected endDrag(event: PointerEvent): void {
    if (this.drag?.pointer !== event.pointerId) {
      // Een andere vinger dan die het laatst een stuk pakte.
      return;
    }
    const { from } = this.drag;
    this.drag = null;
    const to = squareOf(document.elementFromPoint(event.clientX, event.clientY));
    if (!to || from === to || this.state()?.end) {
      return;
    }
    this.look();
    const own = this.ownOn(from);
    if (own) {
      this.dragged = true;
      setTimeout(() => (this.dragged = false));
      this.selectedId.set(own.id);
      if (this.targets().includes(to)) {
        void this.order(to);
      }
    }
  }

  protected askResign(ask: boolean): void {
    this.resigning.set(ask);
    this.focusAfterRender('[data-resign]');
  }

  protected async resign(): Promise<void> {
    this.resigning.set(false);
    await this.submit()({ type: 'resign' });
    this.focusAfterRender(`[data-square="${this.focused()}"]`);
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  /** Met de pijltjes over het bord. */
  protected moveFocus(event: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[event.key];
    const from = squareOf(event.target);
    if (!step || !from) {
      return;
    }
    event.preventDefault();
    const squares = boardSquares(this.side());
    const index = squares.indexOf(from);
    const next = index + step;
    if (squares[next] && (Math.abs(step) === 8 || Math.floor(next / 8) === Math.floor(index / 8))) {
      this.host
        .querySelector<HTMLElement>(`[data-square="${squares[next]}"]`)
        ?.focus({ preventScroll: true });
    }
  }
}

function squareOf(target: EventTarget | null): string | null {
  return target instanceof Element
    ? (target.closest<HTMLElement>('[data-square]')?.dataset['square'] ?? null)
    : null;
}
