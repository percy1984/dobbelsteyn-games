import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Modal } from '../../shared/modal/modal';
import { ChessPiece } from '../chess/chess-piece';
import {
  PieceColor,
  PieceKind,
  PlacedPiece,
  boardSquares,
  parseBoard,
  squarePosition,
} from '../chess/chess.models';
import { TablePlayback } from '../shared/table-playback';
import { FIGHT_MS, Fight, FightScene } from './fight';

interface MoveEntry {
  readonly piece: PieceKind;
  readonly from: string;
  readonly to: string;
  readonly captured: PieceKind | null;
  readonly promotion: PieceKind | null;
  readonly check: boolean;
}

type EndReason =
  'checkmate' | 'stalemate' | 'repetition' | 'fifty' | 'insufficient' | 'agreed' | 'resigned';

/** De kijk op het spel, zoals `BattleChess::view()` op de server hem geeft. */
export interface VechtschaakView {
  readonly settings: { readonly color: string; readonly fights: 'full' | 'short' | 'off' };
  readonly white: number;
  readonly black: number;
  /** De stukken, als eerste deel van een FEN-stand. */
  readonly board: string;
  readonly turnSeat: number | null;
  readonly check: boolean;
  /** Per veld met een eigen stuk waar dat heen mag; leeg als je niet aan zet bent. */
  readonly legal: Readonly<Record<string, readonly string[]>>;
  readonly moves: readonly MoveEntry[];
  /** Wat wit en zwart geslagen hebben. */
  readonly captured: readonly [readonly PieceKind[], readonly PieceKind[]];
  readonly offerSeat: number | null;
  readonly canOffer: boolean;
  readonly end: { readonly reason: EndReason; readonly winner: number | null } | null;
}

interface Table {
  readonly pieces: readonly PlacedPiece[];
  readonly captured: readonly [readonly PieceKind[], readonly PieceKind[]];
  readonly last: readonly string[];
  readonly turnSeat: number | null;
  /** Het stuk dat bij een kort gevecht van het bord verdwijnt. */
  readonly dying: string | null;
}

const PROMOTIONS: readonly PieceKind[] = ['q', 'n', 'r', 'b'];
const VALUE: Readonly<Record<PieceKind, number>> = { q: 5, r: 4, b: 3, n: 2, p: 1, k: 0 };
const SLIDE_MS = 450;

/** Het bord van Vechtschaak: gewoon schaken, en elke slag is een gevecht. */
@Component({
  selector: 'dg-vechtschaak',
  imports: [ChessPiece, FightScene, Modal],
  styleUrls: ['../chess/chess-board.scss', './vechtschaak.scss'],
  template: `
    @if (state(); as state) {
      <div class="chess">
        <div class="bar">
          <button type="button" class="bar__help" (click)="helpOpen.set(true)">
            <span aria-hidden="true">?</span>
            <span class="sr-only">{{ i18n.t('game.vechtschaak.help') }}</span>
          </button>
          <p class="message" aria-live="polite">{{ message() }}</p>
        </div>

        @for (player of players(); track player.color) {
          <div
            class="player"
            [class.player--mine]="$index === 1"
            [class.player--turn]="player.turn"
            [attr.aria-current]="player.turn ? 'true' : null"
          >
            <span class="player__color player__color--{{ player.color }}" aria-hidden="true"></span>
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
          #board
          class="board"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.vechtschaak.board')"
          (keydown)="moveFocus($event)"
        >
          <div class="squares">
            @for (square of squares(); track square.name) {
              <button
                type="button"
                class="square"
                [class.square--dark]="square.dark"
                [class.square--last]="square.last"
                [class.square--selected]="square.selected"
                [class.square--target]="square.target"
                [class.square--capture]="square.target && square.occupied"
                [class.square--check]="square.check"
                [attr.data-square]="square.name"
                [attr.aria-pressed]="square.selected ? 'true' : null"
                [attr.tabindex]="square.name === focused() ? 0 : -1"
                (focus)="focused.set(square.name)"
                (click)="choose(square.name)"
              >
                <span class="sr-only">{{ square.label }}</span>
              </button>
            }
          </div>
          @for (piece of pieces(); track piece.id) {
            <dg-chess-piece
              class="piece"
              [class.piece--dying]="table().dying === piece.id"
              [kind]="piece.kind"
              [color]="piece.color"
              [style.--column]="piece.column"
              [style.--row]="piece.row"
            />
          }
          @if (fight(); as fight) {
            <dg-fight [fight]="fight" />
            <button type="button" class="skip" (click)="skip()">
              {{ i18n.t('game.vechtschaak.skip') }}
            </button>
          }
          @if (promoting(); as to) {
            <div
              class="promotion"
              (keydown.escape)="cancelPromotion()"
              role="group"
              [attr.aria-label]="i18n.t('game.vechtschaak.promotion')"
            >
              @for (kind of promotions; track kind) {
                <button type="button" class="promotion__option" (click)="promote(to, kind)">
                  <dg-chess-piece [kind]="kind" [color]="side()" />
                  <span>{{ pieceName(kind) }}</span>
                </button>
              }
              <button
                type="button"
                class="button button--secondary promotion__cancel"
                (click)="cancelPromotion()"
              >
                {{ i18n.t('game.vechtschaak.promotion.cancel') }}
              </button>
            </div>
          }
        </div>

        <div class="actions">
          @if (resigning() && !state.end) {
            <button type="button" class="button button--danger" data-resign (click)="resign()">
              {{ i18n.t('game.vechtschaak.resign.yes') }}
            </button>
            <button type="button" class="button button--secondary" (click)="askResign(false)">
              {{ i18n.t('game.vechtschaak.resign.no') }}
            </button>
          } @else if (answering()) {
            <button type="button" class="button" (click)="send({ type: 'answerDraw', yes: true })">
              {{ i18n.t('game.vechtschaak.draw.accept') }}
            </button>
            <button
              type="button"
              class="button button--secondary"
              (click)="send({ type: 'answerDraw', yes: false })"
            >
              {{ i18n.t('game.vechtschaak.draw.decline') }}
            </button>
            <button
              type="button"
              class="button button--secondary"
              data-resign
              (click)="askResign(true)"
            >
              {{ i18n.t('game.vechtschaak.resign') }}
            </button>
          } @else {
            <button type="button" class="button button--secondary" (click)="movesOpen.set(true)">
              {{ i18n.t('game.vechtschaak.moves') }}
            </button>
            @if (!state.end) {
              <button
                type="button"
                class="button button--secondary"
                [disabled]="!myTurn() || !state.canOffer"
                (click)="send({ type: 'offerDraw' })"
              >
                {{ i18n.t('game.vechtschaak.draw') }}
              </button>
              <button
                type="button"
                class="button button--secondary"
                data-resign
                [disabled]="disabled()"
                (click)="askResign(true)"
              >
                {{ i18n.t('game.vechtschaak.resign') }}
              </button>
            }
          }
        </div>

        <dg-modal
          [title]="i18n.t('game.vechtschaak.help')"
          [open]="helpOpen()"
          (closed)="helpOpen.set(false)"
        >
          <p>{{ i18n.t('game.vechtschaak.help.move') }}</p>
          <p>{{ i18n.t('game.vechtschaak.help.end') }}</p>
          <p>{{ i18n.t('game.vechtschaak.help.special') }}</p>
          <p>{{ i18n.t('game.vechtschaak.help.keys') }}</p>
        </dg-modal>
        <dg-modal
          [title]="i18n.t('game.vechtschaak.moves')"
          [open]="movesOpen()"
          (closed)="movesOpen.set(false)"
        >
          <ol class="moves">
            @for (pair of moveList(); track $index) {
              <li>{{ pair }}</li>
            } @empty {
              <li class="moves__empty">{{ i18n.t('game.vechtschaak.moves.none') }}</li>
            }
          </ol>
        </dg-modal>
      </div>
    }
  `,
})
export class Vechtschaak {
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

  private readonly board = viewChild<ElementRef<HTMLElement>>('board');
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly promotions = PROMOTIONS;
  protected readonly helpOpen = signal(false);
  protected readonly movesOpen = signal(false);
  protected readonly resigning = signal(false);
  protected readonly fight = signal<Fight | null>(null);
  private skipFight: (() => void) | null = null;

  protected readonly state = computed(() => this.view() as VechtschaakView | undefined);
  /** De kleur onderaan het bord: je eigen kleur. */
  protected readonly side = computed<PieceColor>(() =>
    this.state()?.black === this.mySeatNo() ? 'b' : 'w',
  );

  private readonly announcement = signal('');
  private readonly current = computed<Table>(() => {
    const state = this.state();
    const last = state?.moves.at(-1);
    return {
      pieces: parseBoard(state?.board ?? ''),
      captured: state?.captured ?? [[], []],
      last: last ? [last.from, last.to] : [],
      turnSeat: state?.turnSeat ?? null,
      dying: null,
    };
  });
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    () => this.announcement.set(''),
  );
  protected readonly table = this.playback.table;

  protected readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  protected readonly answering = computed(() => {
    const offer = this.state()?.offerSeat ?? null;
    return this.myTurn() && offer !== null && offer !== this.mySeatNo();
  });

  // Je keuze blijft staan zolang het bord niet verandert.
  private readonly position = computed(
    () => `${this.state()?.board} ${this.state()?.turnSeat} ${this.playback.playing()}`,
  );
  private readonly selected = linkedSignal<string, string | null>({
    source: this.position,
    computation: () => null,
  });
  /** Het veld waar een pion gaat promoveren, zolang je het stuk nog moet kiezen. */
  protected readonly promoting = linkedSignal<string, string | null>({
    source: this.position,
    computation: () => null,
  });
  /** Het veld dat met de tabtoets bereikbaar is; de pijltjes doen de rest. */
  protected readonly focused = linkedSignal<PieceColor, string>({
    source: this.side,
    computation: (side) => (side === 'w' ? 'e2' : 'e7'),
  });

  protected readonly pieces = computed(() =>
    this.table().pieces.map((piece) => ({
      ...piece,
      ...squarePosition(piece.square, this.side()),
    })),
  );

  protected readonly squares = computed(() => {
    const table = this.table();
    const state = this.state();
    const bySquare = new Map(table.pieces.map((piece) => [piece.square, piece]));
    const selected = this.selected();
    const targets = selected ? (state?.legal[selected] ?? []) : [];
    const checked =
      state?.check && !this.playback.playing()
        ? table.pieces.find(
            (piece) => piece.kind === 'k' && piece.color === (this.whiteToMove() ? 'w' : 'b'),
          )?.square
        : null;
    return boardSquares(this.side()).map((name) => {
      const piece = bySquare.get(name);
      const target = targets.includes(name);
      const notes = [
        name,
        piece ? this.fullName(piece) : this.i18n.t('game.vechtschaak.empty'),
        ...(target ? [this.i18n.t('game.vechtschaak.target')] : []),
        ...(name === checked ? [this.i18n.t('game.vechtschaak.check')] : []),
      ];
      return {
        name,
        dark: (name.charCodeAt(0) + Number(name[1])) % 2 === 0,
        last: table.last.includes(name),
        selected: name === selected,
        target,
        occupied: !!piece,
        check: name === checked,
        label: notes.join(', '),
      };
    });
  });

  private readonly whiteToMove = computed(() => (this.state()?.moves.length ?? 0) % 2 === 0);

  /** Eerst de tegenstander, dan jij. */
  protected readonly players = computed(() => {
    const state = this.state();
    const table = this.table();
    const list = (['w', 'b'] as const).map((color, index) => {
      const seat = (color === 'w' ? state?.white : state?.black) ?? -1;
      const captured = [...table.captured[index]].sort((a, b) => VALUE[b] - VALUE[a]);
      const taken = captured.map((kind) => this.pieceName(kind)).join(', ');
      return {
        color,
        name: this.nameOf(seat),
        turn: table.turnSeat === seat,
        captured,
        spoken: this.i18n.t(
          taken ? 'game.vechtschaak.player.captured' : 'game.vechtschaak.player',
          { color: this.colorName(color), taken },
        ),
      };
    });
    return this.side() === 'w' ? list.reverse() : list;
  });

  protected readonly moveList = computed(() => {
    const moves = (this.state()?.moves ?? []).map(
      (move) =>
        `${move.piece === 'p' ? '' : this.pieceName(move.piece) + ' '}${move.from}${move.captured ? '×' : '-'}${move.to}${
          move.promotion ? `=${this.pieceName(move.promotion)}` : ''
        }${move.check ? '+' : ''}`,
    );
    return moves.flatMap((move, i) =>
      i % 2 ? [] : [[move, moves[i + 1]].filter(Boolean).join('  ·  ')],
    );
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.playback.playing()) {
      return this.announcement();
    }
    if (!state) {
      return '';
    }
    if (state.end) {
      return this.i18n.t(`game.vechtschaak.end.${state.end.reason}`, {
        name: state.end.winner === null ? '' : this.nameOf(this.opponentOf(state.end.winner)),
      });
    }
    if (this.resigning()) {
      return this.i18n.t('game.vechtschaak.resign.ask');
    }
    if (state.offerSeat !== null) {
      return state.offerSeat === this.mySeatNo()
        ? this.i18n.t('game.vechtschaak.draw.waiting')
        : this.i18n.t('game.vechtschaak.draw.asked', { name: this.nameOf(state.offerSeat) });
    }
    if (this.promoting()) {
      return this.i18n.t('game.vechtschaak.promotion');
    }
    if (state.turnSeat !== this.mySeatNo()) {
      return this.i18n.t('stage.turnOf', { name: this.nameOf(state.turnSeat ?? -1) });
    }
    return this.i18n.t(state.check ? 'game.vechtschaak.turn.check' : 'game.vechtschaak.turn');
  });

  protected pieceName(kind: PieceKind): string {
    return this.i18n.t(`chess.piece.${kind}`);
  }

  private colorName(color: PieceColor): string {
    return this.i18n.t(`chess.color.${color}`);
  }

  private fullName(piece: { kind: PieceKind; color: PieceColor }): string {
    return this.i18n.t('chess.piece.full', {
      piece: this.pieceName(piece.kind),
      color: this.colorName(piece.color),
    });
  }

  protected choose(square: string): void {
    const state = this.state();
    if (!this.myTurn() || !state || state.offerSeat !== null) {
      return;
    }
    const from = this.selected();
    this.promoting.set(null);
    if (from && state.legal[from]?.includes(square)) {
      const pawn = state.board && this.table().pieces.find((p) => p.square === from)?.kind === 'p';
      if (pawn && (square[1] === '8' || square[1] === '1')) {
        this.promoting.set(square);
        this.focusAfterRender('.promotion__option');
        return;
      }
      void this.send({ type: 'move', from, to: square });
      return;
    }
    this.selected.set(square !== from && state.legal[square] ? square : null);
  }

  protected promote(to: string, promotion: PieceKind): void {
    void this.send({ type: 'move', from: this.selected(), to, promotion });
  }

  protected cancelPromotion(): void {
    this.promoting.set(null);
    this.keepFocus();
  }

  /** Vraagt om bevestiging of trekt dat in. De focus gaat mee naar de knop die ervoor in de plaats komt. */
  protected askResign(ask: boolean): void {
    this.resigning.set(ask);
    this.focusAfterRender('[data-resign]');
  }

  protected async resign(): Promise<void> {
    this.resigning.set(false);
    if (!this.disabled()) {
      await this.submit()({ type: 'resign' });
      this.keepFocus();
    }
  }

  protected async send(move: unknown): Promise<void> {
    if (!this.myTurn()) {
      return;
    }
    await this.submit()(move);
    this.keepFocus();
  }

  protected skip(): void {
    this.skipFight?.();
    this.keepFocus();
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  /** Een knop die verdwijnt neemt de focus mee; dan gaat die terug naar het bord. */
  private keepFocus(): void {
    afterNextRender(
      () => {
        if (!document.activeElement || document.activeElement === document.body) {
          this.focusSquare(this.focused());
        }
      },
      { injector: this.injector },
    );
  }

  private focusSquare(square: string): void {
    this.board()
      ?.nativeElement.querySelector<HTMLElement>(`[data-square="${square}"]`)
      ?.focus({ preventScroll: true });
  }

  /** Met de pijltjes over het bord. */
  protected moveFocus(event: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[event.key];
    const from = (event.target as HTMLElement).dataset['square'];
    if (!step || !from) {
      return;
    }
    event.preventDefault();
    const squares = boardSquares(this.side());
    const index = squares.indexOf(from);
    const next = index + step;
    if (squares[next] && (Math.abs(step) === 8 || Math.floor(next / 8) === Math.floor(index / 8))) {
      this.focusSquare(squares[next]);
    }
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  private opponentOf(seatNo: number): number {
    const state = this.state();
    return (seatNo === state?.white ? state.black : state?.white) ?? -1;
  }

  /** Hoe een slag in beeld komt. Wie minder beweging wil, ziet geen gevechten. */
  private fightStyle(): 'full' | 'short' | 'off' {
    const calm =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return calm ? 'off' : (this.state()?.settings.fights ?? 'off');
  }

  private async showFight(fight: Fight): Promise<void> {
    this.fight.set(fight);
    await Promise.race([
      this.playback.pause(FIGHT_MS),
      new Promise<void>((resolve) => (this.skipFight = resolve)),
    ]);
    this.skipFight = null;
    this.fight.set(null);
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const seat = event['seat'] as number;
    const update = (change: (table: Table) => Partial<Table>): void =>
      this.playback.update((table) => ({ ...table, ...change(table) }));
    const tell = (key: string, params: Record<string, string> = {}): void =>
      this.announcement.set(
        this.i18n.t(`game.vechtschaak.event.${key}` as TranslationKey, {
          name: this.nameOf(seat),
          ...params,
        }),
      );

    switch (event.type) {
      case 'moved':
        return this.playMove(event as GameEvent & MoveEntry, seat, update, tell);
      case 'drawOffered':
        tell('drawOffered');
        return this.playback.pause(900);
      case 'drawAnswered':
        tell(event['yes'] ? 'drawAccepted' : 'drawDeclined');
        return this.playback.pause(1200);
      case 'ended': {
        const last = this.state()?.moves.at(-1);
        if (event['reason'] === 'checkmate' && last) {
          this.announcement.set(this.i18n.t('game.vechtschaak.mate'));
          if (this.fightStyle() === 'full') {
            const color = event['winner'] === this.state()?.white ? 'w' : 'b';
            await this.showFight({ attacker: last.promotion ?? last.piece, victim: 'k', color });
          }
        }
        return;
      }
    }
  }

  private async playMove(
    move: GameEvent & MoveEntry,
    seat: number,
    update: (change: (table: Table) => Partial<Table>) => void,
    tell: (key: string, params?: Record<string, string>) => void,
  ): Promise<void> {
    const color: PieceColor = seat === this.state()?.white ? 'w' : 'b';
    const { from, to, captured } = move;
    const castling = move.piece === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2;
    const params = { piece: this.pieceName(move.piece), to };
    const style = captured ? this.fightStyle() : 'off';
    if (captured) {
      tell('captured', { ...params, victim: this.pieceName(captured) });
    } else {
      tell(castling ? 'castled' : 'moved', params);
    }

    // Bij en passant staat de geslagen pion naast het veld waar je heen gaat.
    const victimSquare = move['enPassant'] ? to[0] + from[1] : to;
    if (captured && style === 'full') {
      update(() => ({ last: [from, to], turnSeat: seat }));
      await this.showFight({ attacker: move.piece, victim: captured, color });
    }
    const victim = this.table().pieces.find((piece) => piece.square === victimSquare)?.id ?? null;
    const slide = (table: Table): readonly PlacedPiece[] =>
      table.pieces.map((piece) => {
        if (piece.square === from) {
          return { ...piece, square: to };
        }
        if (castling && piece.square === (to[0] === 'g' ? 'h' : 'a') + to[1]) {
          return { ...piece, square: (to[0] === 'g' ? 'f' : 'd') + to[1] };
        }
        return piece;
      });

    if (captured && style === 'short') {
      update((table) => ({
        last: [from, to],
        turnSeat: seat,
        dying: victim,
        pieces: slide(table),
      }));
      await this.playback.pause(700);
    }
    update((table) => ({
      last: [from, to],
      turnSeat: seat,
      dying: null,
      pieces: (style === 'short' ? table.pieces : slide(table)).filter(
        (piece) => !captured || piece.id !== victim,
      ),
      captured: captured
        ? (table.captured.map((list, i) =>
            i === (color === 'w' ? 0 : 1) ? [...list, captured] : list,
          ) as unknown as Table['captured'])
        : table.captured,
    }));
    await this.playback.pause(SLIDE_MS + (seat === this.mySeatNo() ? 0 : 350));
    if (move.promotion) {
      const kind = move.promotion;
      update((table) => ({
        pieces: table.pieces.map((piece) => (piece.square === to ? { ...piece, kind } : piece)),
      }));
      tell('promoted', { piece: this.pieceName(kind) });
      await this.playback.pause(700);
    }
  }
}
