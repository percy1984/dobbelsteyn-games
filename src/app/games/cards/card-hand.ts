import { Component, computed, input, output } from '@angular/core';
import { PlayingCard } from './playing-card';

/** Tot en met zoveel kaarten liggen ze ook op een smal scherm naast elkaar. */
const ONE_ROW = 5;

/**
 * De hand van een speler: kaarten die altijd in de breedte passen. Op een smal scherm liggen ze in twee
 * rijen over elkaar, zodat elke kaart met een vinger te raken is; is er genoeg breedte, dan op één rij.
 */
@Component({
  selector: 'dg-card-hand',
  imports: [PlayingCard],
  styleUrl: './card-hand.scss',
  host: { role: 'group' },
  template: `
    <div
      class="hand"
      [class.hand--two]="columns() < cards().length"
      [style.--columns]="columns()"
      [style.--count]="cards().length"
    >
      @for (card of cards(); track card) {
        <button
          type="button"
          class="hand__card"
          [class.hand__card--selected]="selected() === card"
          [class.hand__card--illegal]="isIllegal(card)"
          [disabled]="disabled() || isIllegal(card)"
          [attr.aria-pressed]="selected() === card"
          (click)="pick.emit(card)"
        >
          <dg-card [card]="card" />
        </button>
      }
    </div>
  `,
})
export class CardHand {
  readonly cards = input.required<readonly string[]>();
  readonly selected = input<string | null>(null);
  /** De kaarten die nu gespeeld mogen worden; null als dat niet speelt. De rest wordt gedimd. */
  readonly playable = input<readonly string[] | null>(null);
  readonly disabled = input(false);
  readonly pick = output<string>();

  protected readonly columns = computed(() => {
    const count = this.cards().length;
    return count > ONE_ROW ? Math.ceil(count / 2) : Math.max(count, 1);
  });

  protected isIllegal(card: string): boolean {
    return this.playable()?.includes(card) === false;
  }
}
