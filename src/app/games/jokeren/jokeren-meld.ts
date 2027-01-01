import { Component, computed, inject, input } from '@angular/core';
import { CardPreferences } from '../cards/card-preferences';
import { Rank, Suit, rankLabel } from '../cards/card.models';
import { PlayingCard } from '../cards/playing-card';
import { Meld, standsFor } from './jokeren-rules';

const SYMBOLS: Readonly<Record<string, string>> = { S: '♠', H: '♥', D: '♦', C: '♣' };

/**
 * Een setje of straatje op tafel: de kaarten naast elkaar, half over elkaar heen. Op een joker in een
 * straatje staat voor welke kaart hij ligt. Alleen beeld; de maat is `--meld` (kaartbreedte).
 */
@Component({
  selector: 'dg-jokeren-meld',
  imports: [PlayingCard],
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: flex;
    }
    .slot {
      position: relative;
      flex: none;
      inline-size: var(--meld, 2.25rem);
    }
    .slot + .slot {
      margin-inline-start: calc(var(--meld, 2.25rem) * -0.5);
    }
    dg-card {
      border-radius: 0.25rem;
      box-shadow:
        0 0 0 1px rgb(0 0 0 / 0.45),
        -0.125rem 0.125rem 0.25rem rgb(0 0 0 / 0.35);
    }
    .as {
      position: absolute;
      inset: auto auto 0.125rem 0.0625rem;
      padding-inline: 0.125rem;
      border-radius: 0.1875rem;
      background: #1c1c1c;
      color: #ffffff;
      font-size: max(0.625rem, calc(var(--meld, 2.25rem) * 0.3));
      font-weight: 800;
      line-height: 1.3;
      white-space: nowrap;
    }
  `,
  template: `
    @for (item of items(); track $index) {
      <span class="slot">
        <dg-card [card]="item.card" />
        @if (item.as) {
          <span class="as">{{ item.as }}</span>
        }
      </span>
    }
  `,
})
export class JokerenMeld {
  private readonly prefs = inject(CardPreferences);
  readonly meld = input.required<Meld>();

  protected readonly items = computed(() => {
    const meld = this.meld();
    return meld.cards.map((card, index) => {
      const as = standsFor(meld, index);
      return {
        card,
        as: as && rankLabel(as[1] as Rank, this.prefs.letters()) + SYMBOLS[as[0] as Suit],
      };
    });
  });
}
