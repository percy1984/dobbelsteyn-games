import { Component, inject } from '@angular/core';
import { CardPreferences } from '../cards/card-preferences';
import { CardPreferencesPanel } from '../cards/card-preferences-panel';

/** De kaartvoorkeuren bij Canasta: daar zijn twee kleuren de standaard. */
@Component({
  selector: 'dg-canasta-preferences',
  imports: [CardPreferencesPanel],
  template: `<dg-card-preferences />`,
})
export class CanastaPreferences {
  constructor() {
    inject(CardPreferences).useTwoColourDeck();
  }
}
