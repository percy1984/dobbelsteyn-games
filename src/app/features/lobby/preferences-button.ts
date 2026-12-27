import { Component, inject, input, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Modal } from '../../shared/modal/modal';
import { GamePreferences } from './game-preferences';

/**
 * Het tandwiel met wat een speler voor zijn eigen scherm kiest, zoals de achterkant van de kaarten (zie
 * `GAME_PREFERENCES`). Staat in de lobby en tijdens het spel; een keuze is meteen te zien.
 */
@Component({
  imports: [GamePreferences, Modal],
  selector: 'dg-preferences-button',
  styles: `
    :host {
      display: block;
      flex: none;
    }
    button {
      display: grid;
      place-items: center;
      inline-size: 2.75rem;
      block-size: 2.75rem;
      padding: 0;
      border: 2px solid var(--dg-border);
      border-radius: 50%;
      background: transparent;
      color: var(--dg-text);
      cursor: pointer;

      svg {
        inline-size: 1.375rem;
        block-size: 1.375rem;
        fill: currentColor;
        fill-rule: evenodd;
      }

      &:focus-visible {
        outline: 3px solid var(--dg-focus);
        outline-offset: 2px;
      }
    }
  `,
  template: `
    <button type="button" [attr.aria-label]="i18n.t('prefs.title')" (click)="open.set(true)">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
        />
      </svg>
    </button>
    <dg-modal [title]="i18n.t('prefs.title')" [open]="open()" (closed)="open.set(false)">
      @if (open()) {
        <dg-game-preferences [game]="game()" />
      }
    </dg-modal>
  `,
})
export class PreferencesButton {
  protected readonly i18n = inject(I18n);
  readonly game = input.required<string>();
  protected readonly open = signal(false);
}
