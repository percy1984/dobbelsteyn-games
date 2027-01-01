import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';

/** Jouw kijk op het spel, zoals `Nim::view()` op de server hem geeft. */
export interface NimView {
  readonly startRows: readonly number[];
  readonly rows: readonly number[];
  /** Hoeveel lucifers je per beurt hooguit mag nemen; null is onbeperkt. */
  readonly maxTake: number | null;
  /** Wat er gebeurt met wie de laatste lucifer neemt. */
  readonly last: 'loses' | 'wins';
  readonly lastMove: { readonly seat: number; readonly row: number; readonly count: number } | null;
  readonly turnSeat: number | null;
  readonly winnerSeat: number | null;
}

interface Selection {
  readonly row: number;
  readonly count: number;
}

/** Eén plek voor een lucifer: `count` is hoeveel je er neemt als je deze aantikt. */
interface Slot {
  readonly index: number;
  readonly state: 'present' | 'just-taken' | 'gone';
  readonly count: number;
}

/**
 * Het bord van Nim. Je tikt een lucifer aan: die en alles rechts ervan is dan gekozen. Met de knop
 * eronder neem je ze echt. De regels en de uitslag bewaakt de server.
 */
@Component({
  selector: 'dg-nim',
  imports: [Avatar],
  styleUrl: './nim.scss',
  template: `
    @if (state(); as state) {
      <div class="nim" [class.nim--done]="result()">
        <ul class="duel">
          @for (player of players(); track player.seat) {
            <li
              class="duel__side"
              [class.duel__side--turn]="player.turn"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
              <span class="duel__name"
                >{{ player.name }}
                @if (player.me) {
                  <span class="duel__you">({{ i18n.t('lobby.you') }})</span>
                }
              </span>
            </li>
          }
        </ul>

        <p class="nim__rule">{{ rule() }}</p>

        <div
          #board
          class="nim__board"
          [class.nim__board--lit]="selection()"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.nim.board')"
        >
          @for (row of rows(); track $index) {
            @let rowNo = $index;
            <div
              class="row"
              role="group"
              [class.row--long]="row.length > 7"
              [style.--n]="row.length"
              [attr.aria-label]="
                i18n.t('game.nim.row', { row: rowNo + 1, count: state.rows[rowNo] })
              "
            >
              @for (slot of row; track slot.index) {
                @if (slot.state === 'present') {
                  <button
                    type="button"
                    class="match"
                    [class.match--selected]="isSelected(rowNo, slot)"
                    [disabled]="!canSelect(slot)"
                    [attr.aria-pressed]="isChosen(rowNo, slot)"
                    [attr.aria-label]="
                      i18n.t('game.nim.select', { row: rowNo + 1, count: slot.count })
                    "
                    (click)="select(rowNo, slot)"
                  >
                    <span class="match__stick" aria-hidden="true">
                      @if (isSelected(rowNo, slot)) {
                        <span class="flame"></span>
                      }
                    </span>
                  </button>
                } @else {
                  <span
                    class="match match--gone"
                    [class.match--just-taken]="slot.state === 'just-taken'"
                    aria-hidden="true"
                    [style.--i]="slot.index - state.rows[rowNo]"
                  >
                    <span class="match__stick">
                      @if (slot.state === 'just-taken') {
                        <span class="flame"></span>
                        <span class="smoke"></span>
                      }
                    </span>
                  </span>
                }
              }
            </div>
          }
        </div>

        <p class="nim__last" aria-live="polite">{{ lastMoveText() }}</p>

        @if (!result()) {
          <button
            type="button"
            class="button button--big nim__take"
            [disabled]="!selection() || !myTurn()"
            (click)="take()"
          >
            {{
              selection()
                ? i18n.t('game.nim.take', { count: selection()!.count })
                : i18n.t('game.nim.choose')
            }}
          </button>
        }

        <details class="nim__help">
          <summary>{{ i18n.t('game.nim.help') }}</summary>
          <p>{{ i18n.t('game.nim.help.text') }}</p>
        </details>
      </div>
    }
  `,
})
export class Nim {
  protected readonly i18n = inject(I18n);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  /** Nim heeft geen zetlog nodig; de laatste zet staat in de view. */
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly board = viewChild<ElementRef<HTMLElement>>('board');

  protected readonly state = computed(() => this.view() as NimView | undefined);
  protected readonly myTurn = computed(
    () => !this.disabled() && this.activeSeats().includes(this.mySeatNo()),
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() =>
    JSON.stringify([this.state()?.rows, this.state()?.turnSeat]),
  );

  /**
   * De gekozen lucifers. De keuze vervalt zodra de stand of de beurt verandert, maar niet als het
   * pollen dezelfde stand opnieuw binnenhaalt.
   */
  protected readonly selection = linkedSignal<string, Selection | null>({
    source: this.position,
    computation: () => null,
  });

  protected readonly rows = computed((): Slot[][] => {
    const state = this.state();
    if (!state) {
      return [];
    }
    return state.startRows.map((size, row) => {
      const left = state.rows[row];
      const justTaken = state.lastMove?.row === row ? state.lastMove.count : 0;
      return Array.from({ length: size }, (_, index) => ({
        index,
        state: index < left ? 'present' : index < left + justTaken ? 'just-taken' : 'gone',
        count: left - index,
      }));
    });
  });

  protected readonly players = computed(() =>
    this.seats().map((seat) => ({
      seat: seat.seatNo,
      name: seat.name,
      bot: seat.kind === 'bot',
      me: seat.seatNo === this.mySeatNo(),
      turn: !this.result() && this.state()?.turnSeat === seat.seatNo,
    })),
  );

  constructor() {
    // Genomen lucifers vlammen op, ook die van de ander.
    const fx = inject(Fx);
    let before: number | null = null;
    effect(() => {
      const left = this.state()?.rows.reduce((sum, row) => sum + row, 0);
      if (left === undefined) {
        return;
      }
      if (before !== null && left < before) {
        fx.play('card');
        fx.play(left === 0 ? 'boom' : 'place');
      }
      before = left;
    });
  }

  protected readonly rule = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    const last = this.i18n.t(state.last === 'wins' ? 'game.nim.rule.wins' : 'game.nim.rule.loses');
    return state.maxTake === null
      ? last
      : `${last} ${this.i18n.t('game.nim.rule.max', { count: state.maxTake })}`;
  });

  protected readonly lastMoveText = computed(() => {
    const move = this.state()?.lastMove;
    if (!move) {
      return '';
    }
    // Met wat er nog ligt: zo verschilt elke melding en leest een schermlezer hem ook echt voor.
    const params = {
      row: move.row + 1,
      count: move.count,
      left: this.state()?.rows[move.row] ?? 0,
    };
    return move.seat === this.mySeatNo()
      ? this.i18n.t('game.nim.last.you', params)
      : this.i18n.t('game.nim.last.other', {
          ...params,
          name: this.seats().find((seat) => seat.seatNo === move.seat)?.name ?? '',
        });
  });

  protected canSelect(slot: Slot): boolean {
    const max = this.state()?.maxTake ?? null;
    return this.myTurn() && (max === null || slot.count <= max);
  }

  /** De aangetikte lucifer zelf. */
  protected isChosen(row: number, slot: Slot): boolean {
    const selection = this.selection();
    return selection?.row === row && selection.count === slot.count;
  }

  /** De aangetikte lucifer en alles rechts ervan. */
  protected isSelected(row: number, slot: Slot): boolean {
    const selection = this.selection();
    return selection?.row === row && slot.count <= selection.count;
  }

  protected select(row: number, slot: Slot): void {
    if (this.canSelect(slot)) {
      this.selection.set(this.isChosen(row, slot) ? null : { row, count: slot.count });
    }
  }

  protected async take(): Promise<void> {
    const selection = this.selection();
    if (selection && this.myTurn()) {
      await this.submit()({ type: 'take', ...selection });
      // De knop en de genomen lucifers zijn weg of uitgeschakeld; houd de focus bij het bord.
      this.board()?.nativeElement.focus({ preventScroll: true });
    }
  }
}
