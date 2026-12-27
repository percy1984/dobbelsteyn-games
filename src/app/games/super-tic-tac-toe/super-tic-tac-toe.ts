import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';

type Mark = 'X' | 'O';

/** Jouw kijk op het spel, zoals `SuperTicTacToe::view()` op de server hem geeft. */
export interface SuperTicTacToeView {
  /** Negen kleine borden van negen vakjes. */
  readonly boards: readonly (readonly (Mark | null)[])[];
  /** Per klein bord: null (open), de winnaar, of 'draw' (vol zonder winnaar). */
  readonly boardResults: readonly (Mark | 'draw' | null)[];
  /** De borden waarin nu gespeeld mag worden. */
  readonly allowedBoards: readonly number[];
  /** Plaatsnummer (als tekst) naar teken. */
  readonly marks: Readonly<Record<string, Mark>>;
  readonly yourMark: Mark | null;
  readonly turnSeat: number | null;
  readonly winnerSeat: number | null;
  /** De drie borden waarmee gewonnen is. */
  readonly line: readonly number[] | null;
  readonly tie: 'draw' | 'most-boards';
  readonly lastMove: {
    readonly seat: number;
    readonly board: number;
    readonly cell: number;
  } | null;
}

/**
 * Hier zijn 81 vakjes te klein voor een vinger. Dan is het grote bord een overzicht en speel je in het
 * uitvergrote kleine bord ernaast of eronder.
 */
const COMPACT = '(max-width: 34rem), (max-height: 44rem)';

/**
 * Het bord van Super-Tic-Tac-Toe. Op een groot scherm speel je rechtstreeks in de 81 vakjes; op een
 * klein scherm kies je in het overzicht een bord en speel je in de vergroting (kiezen en bevestigen).
 */
@Component({
  selector: 'dg-super-tic-tac-toe',
  styleUrl: './super-tic-tac-toe.scss',
  template: `
    @if (state(); as state) {
      <div class="sttt" [class.sttt--compact]="compact()">
        <p class="sttt__players">
          @for (player of players(); track player.mark) {
            <span class="sttt__player" [class.sttt__player--me]="player.me">
              <span class="sttt__mark" [attr.data-mark]="player.mark" aria-hidden="true">{{
                player.mark
              }}</span>
              {{ player.name }}
              @if (player.me) {
                ({{ i18n.t('lobby.you') }})
              }
            </span>
          }
        </p>
        <p class="sttt__message" aria-live="polite">{{ message() }}</p>

        <div class="sttt__play">
          <div
            #grid
            class="grid"
            role="group"
            tabindex="-1"
            [attr.aria-label]="i18n.t('game.super-tic-tac-toe.board')"
          >
            @for (cells of state.boards; track $index) {
              @let board = $index;
              @let outcome = state.boardResults[board];
              <div
                class="small"
                role="group"
                [class.small--allowed]="allowed().has(board)"
                [class.small--zoomed]="compact() && zoomed() === board"
                [class.small--line]="state.line?.includes(board)"
                [attr.data-result]="outcome"
                [attr.aria-label]="boardLabel(board)"
              >
                @for (mark of cells; track $index) {
                  @let cell = $index;
                  @if (compact() || outcome) {
                    <span
                      class="cell"
                      [class.cell--last]="isLast(board, cell)"
                      [attr.data-mark]="mark"
                      aria-hidden="true"
                      >{{ mark }}</span
                    >
                  } @else {
                    <button
                      type="button"
                      class="cell"
                      [class.cell--last]="isLast(board, cell)"
                      [attr.data-mark]="mark"
                      [disabled]="!canPlay(board, cell)"
                      [attr.aria-label]="cellLabel(board, cell)"
                      (click)="play(board, cell)"
                    >
                      {{ mark }}
                    </button>
                  }
                }
                @if (outcome === 'X' || outcome === 'O') {
                  <span class="small__winner" [attr.data-mark]="outcome" aria-hidden="true">{{
                    outcome
                  }}</span>
                }
                @if (compact() && canChoose(board)) {
                  <button
                    type="button"
                    class="small__choose"
                    [attr.aria-pressed]="zoomed() === board"
                    [attr.aria-label]="
                      i18n.t('game.super-tic-tac-toe.choose', { board: board + 1 })
                    "
                    (click)="zoomed.set(board)"
                  ></button>
                }
              </div>
            }
          </div>

          @if (compact() && !result()) {
            <div class="zoom">
              @if (zoomed() !== null) {
                @let board = zoomed()!;
                <div
                  class="zoom__grid"
                  role="group"
                  [attr.aria-label]="i18n.t('game.super-tic-tac-toe.zoom', { board: board + 1 })"
                >
                  @for (mark of state.boards[board]; track $index) {
                    <button
                      type="button"
                      class="cell"
                      [class.cell--last]="isLast(board, $index)"
                      [class.cell--picked]="picked() === $index"
                      [attr.data-mark]="picked() === $index ? state.yourMark : mark"
                      [attr.aria-pressed]="picked() === $index"
                      [disabled]="!canPlay(board, $index)"
                      [attr.aria-label]="cellLabel(board, $index)"
                      (click)="pick(board, $index)"
                    >
                      {{ picked() === $index ? state.yourMark : mark }}
                    </button>
                  }
                </div>
              } @else if (myTurn()) {
                <p class="zoom__hint">{{ i18n.t('game.super-tic-tac-toe.chooseHint') }}</p>
              }
            </div>
          }
        </div>

        <details class="sttt__help">
          <summary>{{ i18n.t('game.super-tic-tac-toe.help') }}</summary>
          <p>{{ i18n.t('game.super-tic-tac-toe.help.text') }}</p>
          <p>
            {{
              state.tie === 'draw'
                ? i18n.t('game.super-tic-tac-toe.help.draw')
                : i18n.t('game.super-tic-tac-toe.help.most-boards')
            }}
          </p>
        </details>
      </div>
    }
  `,
})
export class SuperTicTacToe {
  protected readonly i18n = inject(I18n);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  /** Geen zetlog nodig: de laatste zet staat in de view. */
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');

  protected readonly compact = signal(false);
  protected readonly state = computed(() => this.view() as SuperTicTacToeView | undefined);
  protected readonly allowed = computed(() => new Set(this.state()?.allowedBoards ?? []));
  protected readonly myTurn = computed(
    () => !this.disabled() && this.activeSeats().includes(this.mySeatNo()),
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() => JSON.stringify(this.state()?.boards));

  /** Het bord waarin gespeeld moet worden; null bij een vrije keuze. */
  private readonly forced = computed(() => {
    const allowed = this.state()?.allowedBoards ?? [];
    return allowed.length === 1 ? allowed[0] : null;
  });

  /**
   * Het uitvergrote bord: het verplichte bord, of bij een vrije keuze het bord dat je aantikt. Leest
   * alleen `position` en `forced`, zodat je keuze blijft staan als het pollen dezelfde stand ophaalt.
   */
  protected readonly zoomed = linkedSignal<
    { position: string; forced: number | null },
    number | null
  >({
    source: () => ({ position: this.position(), forced: this.forced() }),
    computation: ({ forced }) => forced,
  });

  /**
   * Op een klein scherm kies je eerst een vakje in de vergroting en tik je nog een keer om te plaatsen:
   * een duim zit er zo naast. De keuze vervalt bij een ander bord of een nieuwe stand.
   */
  protected readonly picked = linkedSignal<
    { board: number | null; position: string },
    number | null
  >({
    source: () => ({ board: this.zoomed(), position: this.position() }),
    computation: () => null,
  });

  /** Wie speelt welk teken, in de volgorde X, O. */
  protected readonly players = computed(() => {
    const marks = Object.entries(this.state()?.marks ?? {});
    return (['X', 'O'] as const).map((mark) => {
      const seatNo = Number(marks.find(([, value]) => value === mark)?.[0] ?? -1);
      return { mark, name: this.nameOf(seatNo), me: seatNo === this.mySeatNo() };
    });
  });

  /** De laatste zet, en in jouw beurt waar je mag spelen. */
  protected readonly message = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    if (this.compact() && this.picked() !== null) {
      return this.i18n.t('game.super-tic-tac-toe.confirm', { cell: this.picked()! + 1 });
    }
    const parts: string[] = [];
    const last = state.lastMove;
    if (last && last.seat !== this.mySeatNo()) {
      parts.push(
        this.i18n.t('game.super-tic-tac-toe.last', {
          name: this.nameOf(last.seat),
          board: last.board + 1,
          cell: last.cell + 1,
        }),
      );
    }
    if (this.activeSeats().includes(this.mySeatNo())) {
      const forced = this.forced();
      parts.push(
        forced === null
          ? this.i18n.t('game.super-tic-tac-toe.playAnywhere')
          : this.i18n.t('game.super-tic-tac-toe.playIn', { board: forced + 1 }),
      );
    }
    return parts.join(' ');
  });

  constructor() {
    const query = inject(DOCUMENT).defaultView?.matchMedia?.(COMPACT);
    if (query) {
      const update = (): void => this.compact.set(query.matches);
      update();
      query.addEventListener('change', update);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
    }
  }

  protected canPlay(board: number, cell: number): boolean {
    return this.myTurn() && this.allowed().has(board) && !this.state()?.boards[board][cell];
  }

  /** Alleen bij een vrije keuze valt er in het overzicht iets te kiezen. */
  protected canChoose(board: number): boolean {
    return this.myTurn() && this.allowed().size > 1 && this.allowed().has(board);
  }

  protected isLast(board: number, cell: number): boolean {
    const last = this.state()?.lastMove;
    return last?.board === board && last.cell === cell;
  }

  protected pick(board: number, cell: number): void {
    if (this.picked() === cell) {
      void this.play(board, cell);
    } else if (this.canPlay(board, cell)) {
      this.picked.set(cell);
    }
  }

  protected async play(board: number, cell: number): Promise<void> {
    if (this.canPlay(board, cell)) {
      await this.submit()({ type: 'place', board, cell });
      // Het gekozen vakje is nu uitgeschakeld of weg; houd de focus bij het bord.
      this.grid()?.nativeElement.focus({ preventScroll: true });
    }
  }

  /** Bijvoorbeeld "Bord 5: open. Vakjes met X: 1, 9. Vakjes met O: geen.". */
  protected boardLabel(board: number): string {
    const state = this.state();
    const outcome = state?.boardResults[board];
    if (outcome) {
      return outcome === 'draw'
        ? this.i18n.t('game.super-tic-tac-toe.board.draw', { board: board + 1 })
        : this.i18n.t('game.super-tic-tac-toe.board.won', { board: board + 1, mark: outcome });
    }
    const cellsOf = (mark: Mark): string =>
      (state?.boards[board] ?? [])
        .flatMap((cell, index) => (cell === mark ? [index + 1] : []))
        .join(', ') || this.i18n.t('game.super-tic-tac-toe.board.none');
    return this.i18n.t('game.super-tic-tac-toe.board.open', {
      board: board + 1,
      x: cellsOf('X'),
      o: cellsOf('O'),
    });
  }

  protected cellLabel(board: number, cell: number): string {
    return this.i18n.t('game.super-tic-tac-toe.cell', {
      board: board + 1,
      cell: cell + 1,
      state: this.state()?.boards[board][cell] ?? this.i18n.t('game.super-tic-tac-toe.cell.empty'),
    });
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }
}
