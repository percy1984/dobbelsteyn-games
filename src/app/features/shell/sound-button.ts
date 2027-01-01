import { Component, inject } from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';

/** Zet geluid en trilling aan of uit. */
@Component({
  selector: 'dg-sound-button',
  template: `
    <button
      type="button"
      class="icon-button"
      [attr.aria-label]="i18n.t(fx.enabled() ? 'sound.off' : 'sound.on')"
      (click)="fx.toggle()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
        @if (fx.enabled()) {
          <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
        } @else {
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        }
      </svg>
    </button>
  `,
})
export class SoundButton {
  protected readonly i18n = inject(I18n);
  protected readonly fx = inject(Fx);
}
