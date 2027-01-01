import { Component, input, output } from '@angular/core';
import { CardFan, FanCard } from './card-fan';
import { PlayingCard } from './playing-card';

/** De hand van een speler: open kaarten in een waaier, waarvan je er een kunt kiezen. */
@Component({
  selector: 'dg-card-hand',
  imports: [CardFan, FanCard, PlayingCard],
  host: { role: 'group' },
  styles: `
    :host {
      display: block;
    }
    @media (prefers-reduced-motion: no-preference) {
      button {
        animation: deal 380ms calc(var(--i) * 35ms) var(--dg-spring) backwards;
      }
    }
    @keyframes deal {
      from {
        opacity: 0;
        translate: 0 4rem;
      }
    }
  `,
  template: `
    <dg-card-fan [count]="cards().length">
      @for (card of cards(); track card) {
        <button
          type="button"
          [dgFanCard]="$index"
          [attr.data-card]="card"
          [style.--i]="$index"
          [lifted]="selected() === card"
          [dimmed]="isIllegal(card)"
          [ready]="playable() !== null && !isIllegal(card)"
          [disabled]="disabled() || isIllegal(card)"
          [attr.aria-pressed]="selected() === card"
          (click)="pick.emit(card)"
        >
          <dg-card [card]="card" />
        </button>
      }
    </dg-card-fan>
  `,
})
export class CardHand {
  readonly cards = input.required<readonly string[]>();
  readonly selected = input<string | null>(null);
  /** De kaarten die nu gespeeld mogen worden; null als dat niet speelt. De rest wordt gedimd. */
  readonly playable = input<readonly string[] | null>(null);
  readonly disabled = input(false);
  readonly pick = output<string>();

  protected isIllegal(card: string): boolean {
    return this.playable()?.includes(card) === false;
  }
}
