import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';

type Mark = 'X' | 'O';

const LINES: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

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
 * Hier zijn 81 even grote vakjes te klein voor een vinger. Dan groeit het kleine bord waarin je speelt, en
 * krimpen de acht andere: alles blijft op één bord.
 */
const COMPACT = '(max-width: 34rem), (max-height: 44rem)';

/**
 * Het bord van Super-Tic-Tac-Toe. Op een groot scherm speel je rechtstreeks in de 81 vakjes; op een
 * klein scherm groeit het bord waarin je speelt, en kies en bevestig je een vakje.
 */
@Component({
  selector: 'dg-super-tic-tac-toe',
  imports: [Avatar, NgTemplateOutlet],
  styleUrl: './super-tic-tac-toe.scss',
  template: `
    <ng-template #drawing let-mark>
      <svg class="mark" [attr.data-mark]="mark" viewBox="0 0 100 100" aria-hidden="true">
        @if (mark === 'X') {
          <path pathLength="1" d="M22 22L78 78" />
          <path pathLength="1" class="mark__second" d="M78 22L22 78" />
        } @else {
          <circle pathLength="1" cx="50" cy="50" r="30" />
        }
      </svg>
    </ng-template>

    @if (state(); as state) {
      <div class="sttt" [class.sttt--compact]="compact()">
        <ul class="duel">
          @for (player of players(); track player.mark) {
            <li
              class="duel__side"
              [class.duel__side--turn]="player.turn"
              [attr.data-mark]="player.mark"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
              <span class="duel__name"
                >{{ player.name }}
                @if (player.me) {
                  <span class="duel__you">({{ i18n.t('lobby.you') }})</span>
                }
              </span>
              <span class="sr-only">{{ player.mark }}</span>
              <span class="duel__mark">
                <ng-container
                  [ngTemplateOutlet]="drawing"
                  [ngTemplateOutletContext]="{ $implicit: player.mark }"
                />
              </span>
            </li>
          }
        </ul>
        <p class="sttt__message" aria-live="polite">{{ message() }}</p>

        <div
          #grid
          class="grid"
          role="group"
          tabindex="-1"
          [attr.data-column]="lens()?.column"
          [attr.data-row]="lens()?.row"
          [attr.data-turn]="turnMark()"
          [attr.aria-label]="i18n.t('game.super-tic-tac-toe.board')"
        >
          @for (cells of state.boards; track $index) {
            @let board = $index;
            @let outcome = state.boardResults[board];
            @let open = compact() && !result() && zoomed() === board;
            <div
              class="small"
              role="group"
              [class.small--allowed]="allowed().has(board)"
              [class.small--zoomed]="open"
              [class.small--next]="nextBoard() === board"
              [class.small--line]="state.line?.includes(board)"
              [attr.data-result]="outcome"
              [attr.aria-label]="
                open
                  ? i18n.t('game.super-tic-tac-toe.zoom', { board: board + 1 })
                  : boardLabel(board)
              "
            >
              @for (mark of cells; track $index) {
                @let cell = $index;
                @let chosen = open && picked() === cell;
                @if (outcome || (compact() && !open)) {
                  <span
                    class="cell"
                    [class.cell--last]="isLast(board, cell)"
                    [attr.data-mark]="mark"
                    aria-hidden="true"
                  >
                    @if (mark) {
                      <ng-container
                        [ngTemplateOutlet]="drawing"
                        [ngTemplateOutletContext]="{ $implicit: mark }"
                      />
                    }
                  </span>
                } @else {
                  <button
                    type="button"
                    class="cell"
                    [class.cell--last]="isLast(board, cell)"
                    [class.cell--picked]="chosen"
                    [attr.data-mark]="chosen ? state.yourMark : mark"
                    [attr.aria-pressed]="open ? chosen : null"
                    [disabled]="!canPlay(board, cell)"
                    [attr.aria-label]="cellLabel(board, cell)"
                    (click)="open ? pick(board, cell) : play(board, cell)"
                  >
                    @if (chosen ? state.yourMark : mark; as shown) {
                      <ng-container
                        [ngTemplateOutlet]="drawing"
                        [ngTemplateOutletContext]="{ $implicit: shown }"
                      />
                    }
                  </button>
                }
              }
              @if (outcome === 'X' || outcome === 'O') {
                <span class="small__winner" [attr.data-mark]="outcome" aria-hidden="true">
                  <ng-container
                    [ngTemplateOutlet]="drawing"
                    [ngTemplateOutletContext]="{ $implicit: outcome }"
                  />
                </span>
              }
              @if (compact() && canChoose(board) && !open) {
                <button
                  type="button"
                  class="small__choose"
                  [attr.aria-label]="i18n.t('game.super-tic-tac-toe.choose', { board: board + 1 })"
                  (click)="choose(board)"
                ></button>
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

  private readonly injector = inject(Injector);
  private readonly window = inject(DOCUMENT).defaultView;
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

  /** Waar het uitvergrote bord ligt: daar krijgt het rooster een brede kolom en een hoge rij. */
  protected readonly lens = computed(() => {
    const board = this.compact() && !this.result() ? this.zoomed() : null;
    return board === null ? null : { column: board % 3, row: Math.floor(board / 3) };
  });

  /** Naar welk bord je gekozen vakje de ander stuurt; null als die dan zelf mag kiezen. */
  protected readonly nextBoard = computed(() => {
    const state = this.state();
    const picked = this.compact() ? this.picked() : null;
    if (!state || picked === null || state.boardResults[picked]) {
      return null;
    }
    // Stuur je de ander naar dit bord zelf, en is het met deze zet klaar, dan mag die zelf kiezen.
    const cells = state.boards[picked].map((mark, i) => (i === picked ? state.yourMark : mark));
    const done =
      LINES.some((line) => line.every((i) => cells[i] === state.yourMark)) || !cells.includes(null);
    return picked === this.zoomed() && done ? null : picked;
  });

  /** Het teken van wie aan zet is, voor de kleur van de gloed. */
  protected readonly turnMark = computed(
    () => this.players().find((player) => player.turn)?.mark ?? null,
  );

  /** Wie speelt welk teken, in de volgorde X, O. */
  protected readonly players = computed(() => {
    const marks = Object.entries(this.state()?.marks ?? {});
    return (['X', 'O'] as const).map((mark) => {
      const seatNo = Number(marks.find(([, value]) => value === mark)?.[0] ?? -1);
      const seat = this.seats().find((other) => other.seatNo === seatNo);
      return {
        mark,
        name: seat?.name ?? '',
        seat: seatNo,
        bot: seat?.kind === 'bot',
        turn: !this.result() && this.state()?.turnSeat === seatNo,
        me: seatNo === this.mySeatNo(),
      };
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
          ? this.i18n.t(
              this.compact() && this.zoomed() === null
                ? 'game.super-tic-tac-toe.chooseHint'
                : 'game.super-tic-tac-toe.playAnywhere',
            )
          : this.i18n.t('game.super-tic-tac-toe.playIn', { board: forced + 1 }),
      );
    }
    return parts.join(' ');
  });

  constructor() {
    // Elk teken is een tik op tafel, een gewonnen bord een klap.
    const fx = inject(Fx);
    let before: { moves: number; won: number } | null = null;
    effect(() => {
      const state = this.state();
      if (!state) {
        return;
      }
      const now = {
        moves: state.boards.flat().filter((cell) => cell !== null).length,
        won: state.boardResults.filter((outcome) => outcome === 'X' || outcome === 'O').length,
      };
      if (before && now.moves > before.moves) {
        fx.play(now.won > before.won ? 'boom' : 'place');
      }
      before = now;
    });
    this.glideBoards();

    const query = this.window?.matchMedia?.(COMPACT);
    if (query) {
      const update = (): void => this.compact.set(query.matches);
      update();
      query.addEventListener('change', update);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
    }
  }

  /**
   * Krijgt een ander bord de ruimte, dan schuiven en groeien de negen borden daar naartoe in plaats van te
   * verspringen: we meten waar ze lagen en laten ze van daaruit komen.
   */
  private glideBoards(): void {
    let before: { lens: string; rects: readonly DOMRect[] } | null = null;
    afterRenderEffect(() => {
      const grid = this.grid()?.nativeElement;
      const lens = JSON.stringify(this.lens());
      this.position();
      if (!grid) {
        return;
      }
      const boards = [...grid.children] as HTMLElement[];
      const old = before;
      // Wat nog onderweg is telt niet mee voor de maat.
      const rects = boards.map((board) => {
        board
          .getAnimations?.()
          .forEach((animation) => animation.id === 'glide' && animation.cancel());
        return board.getBoundingClientRect();
      });
      before = { lens, rects };
      const calm = this.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!old || old.lens === lens || calm || typeof grid.animate !== 'function') {
        return;
      }
      boards.forEach((board, i) => {
        board.animate(
          [
            {
              transformOrigin: '0 0',
              transform: `translate(${old.rects[i].x - rects[i].x}px, ${old.rects[i].y - rects[i].y}px) scale(${
                old.rects[i].width / rects[i].width
              }, ${old.rects[i].height / rects[i].height})`,
            },
            { transformOrigin: '0 0', transform: 'none' },
          ],
          { id: 'glide', duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
      });
    });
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

  /** De knop verdwijnt zodra het bord groeit; de focus gaat dan naar het eerste vakje dat vrij is. */
  protected choose(board: number): void {
    this.zoomed.set(board);
    afterNextRender(
      () =>
        this.grid()
          ?.nativeElement.querySelector<HTMLElement>('.small--zoomed .cell:enabled')
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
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
