import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { CityScore } from './city-cards';

/** De eindstand: waar ieders punten vandaan komen, van hoog naar laag. */
@Component({
  selector: 'dg-city-scores',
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
      font-weight: 700;
    }
    th,
    td {
      padding: 0.25rem;
      border-bottom: 1px solid var(--dg-border);
      text-align: end;
    }
    th:first-child {
      overflow-wrap: anywhere;
      text-align: start;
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
          i18n.t('game.stad-en-kroon.scores')
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">{{ i18n.t('summary.player') }}</th>
          <th scope="col">{{ i18n.t('game.stad-en-kroon.scores.buildings') }}</th>
          <th scope="col">{{ i18n.t('game.stad-en-kroon.scores.colors') }}</th>
          <th scope="col">{{ i18n.t('game.stad-en-kroon.scores.complete') }}</th>
          @if (treasury()) {
            <th scope="col">{{ i18n.t('game.stad-en-kroon.scores.treasury') }}</th>
          }
          <th scope="col">{{ i18n.t('summary.total') }}</th>
        </tr>
      </thead>
      <tbody>
        @for (score of sorted(); track score.seat) {
          <tr>
            <th scope="row">{{ score.name }}</th>
            <td>{{ score.buildings }}</td>
            <td>{{ score.colors }}</td>
            <td>{{ score.complete }}</td>
            @if (treasury()) {
              <td>{{ score.treasury }}</td>
            }
            <td>
              <strong>{{ score.total }}</strong>
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class CityScores {
  protected readonly i18n = inject(I18n);
  readonly scores = input.required<readonly CityScore[]>();
  readonly seats = input<readonly SeatView[]>([]);

  protected readonly treasury = computed(() => this.scores().some((score) => score.treasury > 0));
  protected readonly sorted = computed(() =>
    [...this.scores()]
      .sort((a, b) => b.total - a.total || b.buildings - a.buildings || b.gold - a.gold)
      .map((score) => ({
        ...score,
        name: this.seats().find((seat) => seat.seatNo === score.seat)?.name ?? '',
      })),
  );
}
