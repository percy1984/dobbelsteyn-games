import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';

/** De punten van een speler: per kolom een getal, en het totaal. */
export interface ScoreRow {
  readonly seat: number;
  readonly cells: readonly number[];
  readonly total: number;
}

/** Een eindstand waarin je ziet waar de punten vandaan komen, van hoog naar laag. */
@Component({
  selector: 'dg-score-table',
  styles: `
    table {
      width: 100%;
      max-width: 34rem;
      margin-inline: auto;
      border-collapse: collapse;
      font-size: 0.875rem;
    }
    caption {
      padding-bottom: 0.25rem;
      font-family: var(--dg-display);
      font-size: 1.25rem;
    }
    th,
    td {
      padding: 0.25rem;
      border-bottom: 1px solid rgb(255 255 255 / 0.14);
      text-align: end;
    }
    th:first-child {
      overflow-wrap: anywhere;
      text-align: start;
    }
    tbody tr:first-child > * {
      background: color-mix(in oklab, var(--dg-accent) 28%, transparent);
    }
    /* Weinig hoogte: ook zeven spelers passen in beeld. */
    @media (max-height: 45rem) {
      th,
      td {
        padding-block: 0.0625rem;
        line-height: 1.3;
      }
    }
    @media (max-height: 30rem) {
      caption {
        position: absolute;
        clip-path: inset(50%);
      }
    }
  `,
  template: `
    <table>
      <caption>
        {{
          caption()
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">{{ i18n.t('summary.player') }}</th>
          @for (column of columns(); track $index) {
            <th scope="col">{{ column }}</th>
          }
          <th scope="col">{{ i18n.t('summary.total') }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of sorted(); track row.seat) {
          <tr>
            <th scope="row">{{ row.name }}</th>
            @for (cell of row.cells; track $index) {
              <td>{{ cell }}</td>
            }
            <td>
              <strong>{{ row.total }}</strong>
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class ScoreTable {
  protected readonly i18n = inject(I18n);
  readonly caption = input.required<string>();
  readonly columns = input.required<readonly string[]>();
  /** Bij een gelijk totaal blijft deze volgorde staan. */
  readonly rows = input.required<readonly ScoreRow[]>();
  readonly seats = input<readonly SeatView[]>([]);

  protected readonly sorted = computed(() =>
    [...this.rows()]
      .sort((a, b) => b.total - a.total)
      .map((row) => ({
        ...row,
        name: this.seats().find((seat) => seat.seatNo === row.seat)?.name ?? '',
      })),
  );
}
