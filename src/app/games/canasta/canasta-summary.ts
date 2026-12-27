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

/** De telling van een partij, zoals de server hem in `roundEnded` geeft. */
export interface SideScore {
  readonly seats: readonly number[];
  readonly cards: number;
  readonly canastas: number;
  readonly redThrees: number;
  readonly out: number;
  readonly hand: number;
  readonly round: number;
  readonly total: number;
}

const ROWS = ['cards', 'canastas', 'redThrees', 'out', 'hand', 'round', 'total'] as const;

/** De telling na een ronde: een kolom per partij. */
@Component({
  selector: 'dg-canasta-summary',
  styleUrl: './canasta-summary.scss',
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
            <td></td>
            @for (name of names(); track $index) {
              <th scope="col">{{ name }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.key) {
            <tr [class.sum]="row.key === 'round' || row.key === 'total'">
              <th scope="row">{{ row.label }}</th>
              @for (points of row.points; track $index) {
                <td>{{ points }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
      @if (next()) {
        <button #button type="button" class="button" (click)="proceed.emit()">
          {{ i18n.t('summary.next') }}
        </button>
      }
    </div>
  `,
})
export class CanastaSummary {
  protected readonly i18n = inject(I18n);

  readonly caption = input.required<string>();
  readonly scores = input.required<readonly SideScore[]>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly next = input(false);
  readonly proceed = output<void>();

  private readonly button = viewChild<ElementRef<HTMLElement>>('button');

  protected readonly names = computed(() =>
    this.scores().map((score) =>
      score.seats
        .map((seatNo) => this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '')
        .join(' + '),
    ),
  );
  protected readonly rows = computed(() =>
    ROWS.map((key) => ({
      key,
      label: this.i18n.t(`game.canasta.score.${key}`),
      points: this.scores().map((score) => score[key]),
    })),
  );

  constructor() {
    afterNextRender(() => this.button()?.nativeElement.focus({ preventScroll: true }));
  }
}
