import { Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Season } from '../../core/season/season';
import { SeasonArt, SeasonWardrobe } from './season-art';

/** Een vrolijk welkom in het thema van nu. Tik erop om een ander thema te kiezen. */
@Component({
  selector: 'dg-season-banner',
  imports: [SeasonArt],
  styleUrl: './season-banner.scss',
  template: `
    @if (season.look() !== 'geen') {
      <button type="button" class="banner" (click)="season.choosing.set(true)">
        <span class="text">
          <strong>{{ i18n.text('season.' + season.look() + '.greeting') }}</strong>
          <span class="change">{{ i18n.t('season.change') }}</span>
        </span>
        <span class="props" aria-hidden="true">
          @for (prop of wardrobe.look()?.props ?? []; track $index) {
            <dg-season-art [name]="prop" [style.--i]="$index" />
          }
        </span>
      </button>
    }
  `,
})
export class SeasonBanner {
  protected readonly i18n = inject(I18n);
  protected readonly season = inject(Season);
  protected readonly wardrobe = inject(SeasonWardrobe);
}
