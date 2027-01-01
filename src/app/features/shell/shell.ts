import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { Season } from '../../core/season/season';
import { Modal } from '../../shared/modal/modal';
import { SeasonPicker } from '../../shared/season/season-picker';
import { LanguageSwitcher } from './language-switcher';
import { SeasonButton } from './season-button';
import { SoundButton } from './sound-button';

/**
 * Vaste omlijsting: home-knop (altijd naar de platformroot), thema, geluid en taal. Tijdens een spel valt de
 * balk weg. Elke knop en link geeft hier één gedeelde tik: hoorbaar en voelbaar.
 */
@Component({
  imports: [
    RouterLink,
    RouterOutlet,
    LanguageSwitcher,
    Modal,
    SeasonButton,
    SeasonPicker,
    SoundButton,
  ],
  selector: 'dg-shell',
  styleUrl: './shell.scss',
  template: `
    <header class="bar">
      <a
        class="bar__home"
        routerLink="/"
        [attr.aria-label]="i18n.t('app.title') + ', ' + i18n.t('nav.home')"
      >
        <svg class="bar__logo" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <rect x="5" y="9" width="54" height="52" rx="15" fill="#c98500" />
          <rect x="5" y="4" width="54" height="52" rx="15" fill="#ffc53d" />
          <g fill="#2b1900">
            <circle cx="21" cy="19" r="5" />
            <circle cx="43" cy="19" r="5" />
            <circle cx="32" cy="30" r="5" />
            <circle cx="21" cy="41" r="5" />
            <circle cx="43" cy="41" r="5" />
          </g>
        </svg>
        <span class="bar__name">{{ i18n.t('app.title') }}</span>
      </a>
      <dg-season-button />
      <dg-sound-button />
      <dg-language-switcher />
    </header>
    <router-outlet />
    <dg-modal
      [title]="i18n.t('season.title')"
      [open]="season.choosing()"
      (closed)="season.choosing.set(false)"
    >
      @defer (when season.choosing()) {
        @if (season.choosing()) {
          <dg-season-picker />
        }
      }
    </dg-modal>
  `,
})
export class Shell {
  protected readonly i18n = inject(I18n);
  protected readonly season = inject(Season);

  constructor() {
    const document = inject(DOCUMENT);
    const fx = inject(Fx);
    const onClick = (event: Event): void => {
      const target = event.target instanceof Element ? event.target.closest('button, a') : null;
      if (target && !target.closest('[data-fx="off"]')) {
        fx.play('tap');
      }
    };
    document.addEventListener('click', onClick, { passive: true });
    inject(DestroyRef).onDestroy(() => document.removeEventListener('click', onClick));
  }
}
