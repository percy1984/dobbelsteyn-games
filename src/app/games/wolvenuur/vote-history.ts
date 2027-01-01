import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { WolvenuurView } from './wolvenuur.models';

/**
 * Alle vorige stemrondes: een rij per speler en een kolom per dag, de nieuwste vooraan. Zo zie je van een
 * speler (bijvoorbeeld wie vannacht viel) in een oogopslag op wie die steeds stemde.
 */
@Component({
  selector: 'dg-vote-history',
  styles: `
    /* De tabel schuift zelf opzij; het dorp eromheen wordt er niet breder van. */
    :host {
      display: block;
      min-inline-size: 0;
    }

    summary {
      padding-inline: 0.875rem;
      border-radius: 1.125rem;
      background: rgb(0 0 0 / 0.26);
      min-block-size: 2.75rem;
      padding-block: 0.625rem;
      box-sizing: border-box;
      font-weight: 700;
      cursor: pointer;
    }

    .scroll {
      overflow-x: auto;
      border-radius: 1rem;
      background: var(--dg-surface);
    }

    summary:focus-visible,
    .scroll:focus-visible {
      outline: 3px solid var(--dg-focus);
      outline-offset: 2px;
    }

    table {
      inline-size: 100%;
      border-collapse: collapse;
      font-size: 0.9375rem;
      line-height: 1.25;
    }

    th,
    td {
      min-inline-size: 5rem;
      max-inline-size: 9rem;
      padding: 0.375rem 0.5rem;
      border-block-end: 1px solid var(--dg-border);
      overflow-wrap: anywhere;
      text-align: start;
      vertical-align: top;
    }

    tr:last-child > * {
      border-block-end: 0;
    }

    /* De namen blijven staan als je opzij schuift. */
    th:first-child,
    thead td {
      position: sticky;
      inset-inline-start: 0;
      background: var(--dg-surface);
    }

    small {
      display: block;
      color: var(--dg-muted);
      font-size: 0.8125rem;
      font-weight: 400;
    }

    details[open] summary {
      margin-block-end: 0.375rem;
    }

    .hit {
      color: #ffc2b5;
      font-weight: 800;
    }
  `,
  template: `
    <details>
      <summary>{{ i18n.t('game.wolvenuur.history') }}</summary>
      <div
        class="scroll"
        role="region"
        tabindex="0"
        [attr.aria-label]="i18n.t('game.wolvenuur.history')"
      >
        <table>
          <thead>
            <tr>
              <td></td>
              @for (round of rounds(); track round.day) {
                <th scope="col">
                  {{ i18n.t('game.wolvenuur.history.day', { day: round.day }) }}
                  <small>{{
                    round.out === null
                      ? i18n.t('game.wolvenuur.history.nobody')
                      : i18n.t('game.wolvenuur.history.out', { name: name(round.out) })
                  }}</small>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (player of players(); track player.seat) {
              <tr>
                <th scope="row">
                  {{ name(player.seat) }}
                  @if (!player.alive) {
                    <small>{{
                      player.role
                        ? i18n.text('game.wolvenuur.role.' + player.role)
                        : i18n.t('game.wolvenuur.out')
                    }}</small>
                  }
                </th>
                @for (round of rounds(); track round.day) {
                  <td
                    [class.hit]="round.out !== null && round.targets.get(player.seat) === round.out"
                  >
                    {{ choice(round.targets.get(player.seat)) }}
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
})
export class VoteHistory {
  protected readonly i18n = inject(I18n);

  readonly history = input.required<WolvenuurView['rounds']>();
  readonly players = input.required<WolvenuurView['players']>();
  readonly names = input.required<ReadonlyMap<number, string>>();

  protected readonly rounds = computed(() =>
    this.history()
      .map(({ day, seat, votes }) => ({
        day,
        out: seat,
        targets: new Map(votes.map((vote) => [vote.seat, vote.target])),
      }))
      .reverse(),
  );

  protected name(seat: number): string {
    return this.names().get(seat) ?? '';
  }

  /** Blanco, of een streepje voor wie er toen al uit lag. */
  protected choice(target: number | null | undefined): string {
    return target === undefined
      ? '–'
      : target === null
        ? this.i18n.t('game.wolvenuur.blank')
        : this.name(target);
  }
}
