import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/** Het (nog niet gestandaardiseerde) event waarmee een browser aanbiedt de site te installeren. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

/** Zet de spellen als app op het beginscherm. Alleen te zien als de browser dat aanbiedt. */
@Component({
  selector: 'dg-install-button',
  styles: `
    :host {
      display: grid;
      justify-items: center;
      margin-top: 1.75rem;
    }
  `,
  template: `
    @if (prompt(); as event) {
      <button type="button" class="button button--secondary" (click)="install(event)">
        {{ i18n.t('home.install') }}
      </button>
    }
  `,
})
export class InstallButton {
  protected readonly i18n = inject(I18n);
  protected readonly prompt = signal<InstallPromptEvent | null>(null);

  constructor() {
    const view = inject(DOCUMENT).defaultView;
    const onPrompt = (event: Event): void => {
      event.preventDefault();
      this.prompt.set(event as InstallPromptEvent);
    };
    view?.addEventListener('beforeinstallprompt', onPrompt);
    inject(DestroyRef).onDestroy(() => view?.removeEventListener('beforeinstallprompt', onPrompt));
  }

  protected async install(event: InstallPromptEvent): Promise<void> {
    this.prompt.set(null);
    await event.prompt();
  }
}
