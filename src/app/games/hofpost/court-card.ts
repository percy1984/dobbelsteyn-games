import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CourtArt } from './court-art';
import { CourtCard, Edition, valueOf } from './court-cards';

/**
 * Een kaart van Hofpost als koninklijke briefkaart: portret, lakzegel met de waarde en een naamlint. Met
 * `effect` staat eronder wat hij doet. De maten volgen uit de breedte. `layout` `row` is een lage strook.
 */
@Component({
  selector: 'dg-court-card',
  imports: [CourtArt],
  styleUrl: './court-card.scss',
  host: { '[class.row]': "layout() === 'row'", '[class.bare]': '!effect()' },
  template: `
    <span class="card">
      <dg-court-art class="card__art" [card]="card()" />
      <span class="card__seal court__value">{{ value() }}</span>
      <span class="card__name court__name">{{ name() }}</span>
      @if (effect()) {
        <span class="card__effect court__effect">{{
          i18n.text('game.hofpost.effect.' + card())
        }}</span>
      }
    </span>
  `,
})
export class CourtCardFace {
  protected readonly i18n = inject(I18n);

  readonly card = input.required<CourtCard>();
  readonly edition = input.required<Edition>();
  readonly effect = input(false);
  readonly layout = input<'card' | 'row'>('card');

  protected readonly value = computed(() => valueOf(this.edition(), this.card()));
  protected readonly name = computed(() => this.i18n.text(`game.hofpost.card.${this.card()}`));
}
