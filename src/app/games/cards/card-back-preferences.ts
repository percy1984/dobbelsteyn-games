import { Component } from '@angular/core';
import { CardPreferencesPanel } from './card-preferences-panel';

/** De voorkeuren bij spellen met eigen kaarten: alleen de achterkant is te kiezen. */
@Component({
  selector: 'dg-card-back-preferences',
  imports: [CardPreferencesPanel],
  template: `<dg-card-preferences [backOnly]="true" />`,
})
export class CardBackPreferences {}
