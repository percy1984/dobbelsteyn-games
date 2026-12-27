import { Component, computed, input } from '@angular/core';
import { PlayingCard } from '../cards/playing-card';
import { isWild } from './canasta-rules';

/** Bij meer kaarten schuiven ze dichter op elkaar, zodat de kolom niet hoger wordt. */
const LOOSE = 6;

/**
 * Een combinatie op tafel: de kaarten onder elkaar, elk iets lager dan de vorige. Jokers en tweeën liggen
 * bovenaan (onderop de stapel), de echte kaarten eroverheen. Alleen beeld; de maat is `--meld` (breedte).
 */
@Component({
  selector: 'dg-canasta-meld',
  imports: [PlayingCard],
  host: { 'aria-hidden': 'true', '[class]': 'kind()', '[style.--tight]': 'tight()' },
  styles: `
    :host {
      --strip: calc(var(--meld, 2rem) * 0.34 * var(--tight));
      display: block;
      inline-size: var(--meld, 2rem);
    }
    dg-card {
      border-radius: 0.25rem;
      box-shadow: 0 0 0 1px rgb(0 0 0 / 0.45);
    }
    dg-card + dg-card {
      margin-block-start: calc(var(--strip) - var(--meld, 2rem) * 1.4);
    }
    .count {
      display: block;
      margin-block-start: 0.1875rem;
      border: 1px solid #6b6b6b;
      border-radius: 0.25rem;
      background: #ffffff;
      color: #1c1c1c;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1.25;
      text-align: center;
    }
    /* Canasta: vol gekleurd. Zuiver goud, met wilde kaarten blauw. */
    :host(.natural) .count {
      border-color: #6b4e00;
      background: #ffd34d;
    }
    :host(.mixed) .count {
      border-color: #0d3b66;
      background: #cfe3f7;
    }
  `,
  template: `
    @for (card of ordered(); track $index) {
      <dg-card [card]="card" />
    }
    <span class="count">{{ ordered().length }}</span>
  `,
})
export class CanastaMeld {
  readonly cards = input.required<readonly string[]>();
  readonly kind = input<'open' | 'natural' | 'mixed'>('open');

  protected readonly ordered = computed(() => [
    ...this.cards().filter(isWild),
    ...this.cards().filter((card) => !isWild(card)),
  ]);
  protected readonly tight = computed(() => Math.min(1, LOOSE / (this.cards().length - 1 || 1)));
}
