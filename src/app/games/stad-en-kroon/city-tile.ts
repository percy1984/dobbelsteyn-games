import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { CityBuilding } from './city-building';
import { Building, colorOf, priceOf } from './city-cards';
import { CityEmblem } from './city-emblem';

/**
 * De voorkant van een gebouwkaart: het gebouw in het landschap, een munt met de prijs, het teken van de
 * kleur en de naam. Vult het vak waar hij in staat; letters en munt groeien mee.
 */
@Component({
  selector: 'dg-city-tile',
  imports: [CityBuilding, CityEmblem],
  host: { '[class]': "'tile-' + color()" },
  styleUrl: './city-tile.scss',
  template: `
    <span class="tile">
      <span class="tile__art">
        <dg-city-building [card]="card()" />
      </span>
      <span class="tile__coin">{{ cost() ?? price() }}</span>
      <dg-city-emblem class="tile__emblem" [kind]="color()" />
      <span class="tile__name">{{ text('card.' + card()) }}</span>
      <span class="sr-only">{{ text('color.' + color()) }}</span>
    </span>
  `,
})
export class CityTile {
  private readonly i18n = inject(I18n);

  readonly card = input.required<Building>();
  /** Een ander bedrag op de munt, bijvoorbeeld wat slopen kost. */
  readonly cost = input<number | null>(null);
  protected readonly color = computed(() => colorOf(this.card()));
  protected readonly price = computed(() => priceOf(this.card()));

  protected text(key: string): string {
    return this.i18n.t(`game.stad-en-kroon.${key}` as TranslationKey);
  }
}
