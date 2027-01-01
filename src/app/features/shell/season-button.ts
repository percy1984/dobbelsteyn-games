import { Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Season } from '../../core/season/season';
import { SeasonArt, SeasonWardrobe } from '../../shared/season/season-art';

/** Opent de themakiezer; op de knop staat iets uit het thema van nu. */
@Component({
  selector: 'dg-season-button',
  imports: [SeasonArt],
  styles: `
    dg-season-art {
      inline-size: 1.625rem;
    }
  `,
  template: `
    <button
      type="button"
      class="icon-button"
      [attr.aria-label]="i18n.t('season.button')"
      (click)="season.choosing.set(true)"
    >
      @if (wardrobe.look(); as look) {
        <dg-season-art [name]="look.props[1]" />
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M12 3a9 9 0 1 0 0 18c2 0 2-1.500 1.300-2.700-.8-1.400 0-2.800 1.700-2.800h2.500A3.500 3.500 0 0 0 21 12c0-5-4-9-9-9zM7.500 11.500v.01M10.500 7.500v.01M15 7.800v.01"
          />
        </svg>
      }
    </button>
  `,
})
export class SeasonButton {
  protected readonly i18n = inject(I18n);
  protected readonly season = inject(Season);
  protected readonly wardrobe = inject(SeasonWardrobe);
}
