import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isImplemented } from '../engine/mechanics';
import { MECHANICS } from '../engine/mechanics/registry';
import { GameTexts } from '../i18n/game-texts';
import type { GameTextKey } from '../i18n/nl';
import { SettingsStore } from '../settings/settings-store';
import { themeById } from '../themes/themes';
import { MechanicCard } from './mechanic-card';

/** "Hoe werkt het?": de uitleg en alle uitlegkaarten, later terug te lezen. */
@Component({
  selector: 'dg-dor-how-it-works',
  imports: [MechanicCard, RouterLink],
  host: { class: 'world', 'data-game': 'drie-op-een-rij' },
  template: `
    <main class="how">
      <h1>{{ texts.t('uitleg.titel') }}</h1>
      <h2>{{ texts.t('uitleg.basis') }}</h2>
      <ol class="how__steps">
        @for (key of steps; track key) {
          <li>{{ texts.t(key) }}</li>
        }
      </ol>
      <h2>{{ texts.t('uitleg.elementen') }}</h2>
      <ul class="how__cards">
        @for (id of mechanics(); track id) {
          <li><dg-dor-mechanic-card [mechanic]="id" [theme]="theme()" /></li>
        }
      </ul>
      <a class="button button--big" routerLink="..">{{ texts.t('uitleg.terug') }}</a>
    </main>
  `,
  styles: `
    :host[data-game] {
      --dg-surface: #2b1563;
      --dg-raised: #4c2b9f;
    }
    :host {
      display: block;
      min-block-size: calc(100dvh - var(--dg-bar-height));
      font-family: 'Atkinson Hyperlegible', system-ui, sans-serif;
      font-size: 1.125rem;
    }
    main {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
      margin: 0 auto;
      padding: 1.5rem 1rem 2rem;
    }
    h1,
    h2,
    p {
      margin: 0;
    }
    h1 {
      color: var(--dg-accent);
      font-size: 2.25rem;
      font-weight: 400;
      text-align: center;
    }
    h2 {
      margin-top: 0.75rem;
      font-size: 1.5rem;
      font-weight: 400;
    }
    ul,
    ol {
      display: grid;
      gap: 0.625rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding: 0.875rem 1rem;
      border-radius: 1.25rem;
      background: linear-gradient(rgb(255 255 255 / 0.12), rgb(255 255 255 / 0.06));
      box-shadow:
        inset 0 1px 0 rgb(255 255 255 / 0.2),
        0 0.25rem 0 rgb(0 0 0 / 0.25);
    }
    .how__steps li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.875rem;
      align-items: center;
      counter-increment: stap;
    }
    .how__steps li::before {
      display: grid;
      place-items: center;
      inline-size: 2.5rem;
      block-size: 2.5rem;
      border-radius: 50%;
      background: var(--dg-accent);
      color: var(--dg-on-accent);
      font-family: var(--dg-display);
      font-size: 1.375rem;
      content: counter(stap);
    }
  `,
})
export class HowItWorks {
  protected readonly texts = inject(GameTexts);
  protected readonly steps: readonly GameTextKey[] = ['intro.1', 'intro.2', 'intro.3'];
  private readonly settings = inject(SettingsStore);
  protected readonly theme = computed(() => themeById(this.settings.settings().theme));
  protected readonly mechanics = computed(() =>
    MECHANICS.filter((info) => isImplemented(info.id)).map((info) => info.id),
  );
}
