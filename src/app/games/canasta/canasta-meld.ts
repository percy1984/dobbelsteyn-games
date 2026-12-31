import { Component, computed, input } from '@angular/core';
import { PlayingCard } from '../cards/playing-card';
import { isWild } from './canasta-rules';

/**
 * Een combinatie op tafel: de kaarten onder elkaar, elk iets lager dan de vorige. Jokers en tweeën liggen
 * bovenaan (onderop de stapel), de echte kaarten eroverheen. Een canasta is een dichtgeschoven stapeltje
 * met een kaart in zicht: rood is zuiver, zwart is gemengd. `flipped` legt alles andersom, zoals je de
 * kaarten van iemand tegenover je ziet. Alleen beeld; de maat is `--meld` (breedte).
 */
@Component({
  selector: 'dg-canasta-meld',
  imports: [PlayingCard],
  host: { 'aria-hidden': 'true', '[class]': 'kind()', '[class.flipped]': 'flipped()' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.1875rem;
      inline-size: var(--meld, 2rem);
    }
    :host(.flipped) {
      flex-direction: column-reverse;
    }
    :host(.flipped) .cards {
      rotate: 180deg;
    }
    dg-card {
      border-radius: 0.25rem;
      box-shadow: 0 0 0 1px rgb(0 0 0 / 0.45);
    }
    dg-card + dg-card {
      margin-block-start: calc(var(--meld, 2rem) * (var(--strip, 0.34) - 1.4));
    }
    .count {
      border: 1px solid #6b6b6b;
      border-radius: 0.25rem;
      background: #ffffff;
      color: #1c1c1c;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1.25;
      text-align: center;
    }
    /* Canasta: de randen van de kaarten eronder, en het aantal vol gekleurd. Zuiver goud, gemengd blauw. */
    :host(:not(.open)) dg-card {
      box-shadow:
        0 0 0 1px rgb(0 0 0 / 0.6),
        2px 2px 0 #ffffff,
        2px 2px 0 1px rgb(0 0 0 / 0.6),
        4px 4px 0 #ffffff,
        4px 4px 0 1px rgb(0 0 0 / 0.6);
    }
    :host(:not(.open)) {
      gap: 0.4375rem;
    }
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
    <div class="cards">
      @for (card of shown(); track $index) {
        <dg-card [card]="card" />
      }
    </div>
    <span class="count">{{ cards().length }}</span>
  `,
})
export class CanastaMeld {
  readonly cards = input.required<readonly string[]>();
  readonly kind = input<'open' | 'natural' | 'mixed'>('open');
  readonly flipped = input(false);

  protected readonly shown = computed(() => {
    const natural = this.cards().filter((card) => !isWild(card));
    if (this.kind() === 'open') {
      return [...this.cards().filter(isWild), ...natural];
    }
    const suits = this.kind() === 'natural' ? 'HD' : 'SC';
    // Bij vier rode en drie wilde kaarten is er geen zwarte; de kleur hoort dan toch te kloppen.
    return [natural.find((card) => suits.includes(card[0])) ?? suits[0] + natural[0][1]];
  });
}
