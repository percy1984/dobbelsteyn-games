import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';

/** De score van één speler na een ronde. */
export interface RoundScore {
  readonly seat: number;
  readonly round: number;
  readonly total: number;
}

/**
 * De stand na een ronde, van laag naar hoog (of andersom met `highestFirst`). Met `next` staat er
 * een knop bij om verder te gaan; die krijgt meteen de focus.
 */
@Component({
  selector: 'dg-round-summary',
  imports: [Avatar],
  styleUrl: './round-summary.scss',
  template: `
    <div class="summary">
      <table>
        <caption>
          {{
            caption()
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ i18n.t('summary.player') }}</th>
            <th scope="col">{{ i18n.t('summary.round') }}</th>
            <th scope="col">{{ i18n.t('summary.total') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (score of sorted(); track score.seat) {
            <tr [style.--i]="$index">
              <th scope="row">
                <span
                  ><dg-avatar [name]="score.name" [bot]="score.bot" [seat]="score.seat" />{{
                    score.name
                  }}</span
                >
              </th>
              <td>{{ score.round }}</td>
              <td>{{ score.total }}</td>
            </tr>
          }
        </tbody>
      </table>
      <ng-content />
      @if (next()) {
        <button #button type="button" class="button" (click)="proceed.emit()">
          {{ i18n.t('summary.next') }}
        </button>
      }
    </div>
  `,
})
export class RoundSummary {
  protected readonly i18n = inject(I18n);

  readonly caption = input.required<string>();
  readonly scores = input.required<readonly RoundScore[]>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly highestFirst = input(false);
  readonly next = input(false);
  readonly proceed = output<void>();

  private readonly button = viewChild<ElementRef<HTMLElement>>('button');

  protected readonly sorted = computed(() =>
    [...this.scores()]
      .sort((a, b) => (this.highestFirst() ? b.total - a.total : a.total - b.total))
      .map((score) => ({
        ...score,
        name: this.seats().find((seat) => seat.seatNo === score.seat)?.name ?? '',
        bot: this.seats().find((seat) => seat.seatNo === score.seat)?.kind === 'bot',
      })),
  );

  constructor() {
    afterNextRender(() => this.button()?.nativeElement.focus({ preventScroll: true }));
  }
}
