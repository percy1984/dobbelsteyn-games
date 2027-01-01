import { Component, computed, effect, inject, input } from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';

/** Jouw kijk op het spel, zoals `TicTacToe::view()` op de server hem geeft. */
interface TicTacToeView {
  readonly board: readonly (null | 'X' | 'O')[];
  /** Plaatsnummer (als tekst) naar teken. */
  readonly marks: Readonly<Record<string, 'X' | 'O'>>;
  readonly yourMark: 'X' | 'O' | null;
  readonly turnSeat: number | null;
  readonly winnerSeat: number | null;
  readonly line: readonly number[] | null;
  readonly moves: number;
}

/**
 * Het bord van Tic-Tac-Toe. Het platform (`GameStage`) geeft alle inputs uit het spelcontract mee,
 * ook de niet-gebruikte, en toont zelf de beurtmelding en uitslag.
 */
@Component({
  selector: 'dg-tic-tac-toe',
  imports: [Avatar],
  styleUrl: './tic-tac-toe.scss',
  template: `
    <div class="ttt">
      <ul class="duel">
        @for (player of players(); track player.mark) {
          <li
            class="duel__side"
            [class.duel__side--turn]="player.turn"
            [class.duel__side--me]="player.me"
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
            <svg class="duel__mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
              @if (player.mark === 'X') {
                <path d="M24 24L76 76M76 24L24 76" />
              } @else {
                <circle cx="50" cy="50" r="29" />
              }
            </svg>
          </li>
        }
      </ul>

      <div class="board" role="group" [attr.aria-label]="i18n.t('game.tic-tac-toe.board')">
        @for (cell of board(); track $index) {
          <button
            type="button"
            class="cell"
            [class.cell--win]="winning().has($index)"
            [attr.data-mark]="cell"
            [disabled]="!canPlay($index)"
            [attr.aria-label]="label($index)"
            (click)="play($index)"
          >
            @if (cell) {
              <svg class="cell__mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                @if (cell === 'X') {
                  <path pathLength="1" d="M24 24L76 76" />
                  <path pathLength="1" class="cell__second" d="M76 24L24 76" />
                } @else {
                  <circle pathLength="1" cx="50" cy="50" r="29" />
                }
              </svg>
            }
          </button>
        }
        @if (strike(); as strike) {
          <svg class="strike" viewBox="0 0 300 300" aria-hidden="true" focusable="false">
            <path pathLength="1" [attr.d]="strike" />
          </svg>
        }
      </div>
    </div>
  `,
})
export class TicTacToe {
  protected readonly i18n = inject(I18n);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  /** Tic-Tac-Toe heeft geen zetlog nodig; de input hoort bij het contract. */
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly state = computed(() => this.view() as TicTacToeView | undefined);

  protected readonly board = computed(() => this.state()?.board ?? Array(9).fill(null));
  protected readonly winning = computed(() => new Set(this.state()?.line ?? []));

  /** De streep door de winnende rij, net voorbij de buitenste twee vakjes. */
  protected readonly strike = computed(() => {
    const line = this.state()?.line;
    if (!line) {
      return null;
    }
    const centre = (index: number) => [(index % 3) * 100 + 50, Math.floor(index / 3) * 100 + 50];
    const [x1, y1] = centre(line[0]);
    const [x2, y2] = centre(line[line.length - 1]);
    const [dx, dy] = [Math.sign(x2 - x1) * 32, Math.sign(y2 - y1) * 32];
    return `M${x1 - dx} ${y1 - dy}L${x2 + dx} ${y2 + dy}`;
  });

  constructor() {
    // Elk nieuw teken op het bord is een tik op tafel, ook dat van de ander.
    const fx = inject(Fx);
    let before: number | null = null;
    effect(() => {
      const moves = this.board().filter((cell) => cell !== null).length;
      if (before !== null && moves > before) {
        fx.play('place');
      }
      before = moves;
    });
  }

  /** Wie speelt welk teken, in de volgorde X, O. */
  protected readonly players = computed(() => {
    const state = this.state();
    if (!state) {
      return [];
    }
    return (['X', 'O'] as const).map((mark) => {
      const seatNo = Object.entries(state.marks).find(([, value]) => value === mark)?.[0];
      const seat = this.seats().find((other) => String(other.seatNo) === seatNo);
      return {
        mark,
        name: seat?.name ?? '',
        seat: seat?.seatNo ?? 0,
        bot: seat?.kind === 'bot',
        turn: !this.result() && state.turnSeat === seat?.seatNo,
        me: seatNo !== undefined && Number(seatNo) === this.mySeatNo(),
      };
    });
  });

  /** Mag je nu op dit vakje spelen? Lege vakjes in jouw beurt, zolang er niets onderweg is. */
  protected canPlay(index: number): boolean {
    return (
      !this.disabled() &&
      this.board()[index] === null &&
      this.activeSeats().includes(this.mySeatNo())
    );
  }

  protected play(index: number): void {
    if (this.canPlay(index)) {
      void this.submit()({ cell: index });
    }
  }

  /** Toegankelijke beschrijving van een vakje, bijvoorbeeld "Rij 1, kolom 2: leeg". */
  protected label(index: number): string {
    const cell = this.board()[index];
    const stateKey =
      cell === 'X'
        ? 'game.tic-tac-toe.cell.x'
        : cell === 'O'
          ? 'game.tic-tac-toe.cell.o'
          : 'game.tic-tac-toe.cell.empty';
    return this.i18n.t('game.tic-tac-toe.cell', {
      row: Math.floor(index / 3) + 1,
      col: (index % 3) + 1,
      state: this.i18n.t(stateKey),
    });
  }
}
