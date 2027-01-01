import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameTexts } from '../i18n/game-texts';

/** Credits: wie heeft wat gemaakt, met licenties. */
@Component({
  selector: 'dg-dor-credits',
  imports: [RouterLink],
  host: { class: 'world', 'data-game': 'drie-op-een-rij' },
  template: `
    <main class="credits">
      <h1>{{ texts.t('credits.titel') }}</h1>
      <p>{{ texts.t('credits.intro') }}</p>
      <ul>
        <li>{{ texts.t('credits.tekeningen') }}</li>
        <li>{{ texts.t('credits.lettertype') }}</li>
        <li>{{ texts.t('credits.geluid') }}</li>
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
  `,
})
export class Credits {
  protected readonly texts = inject(GameTexts);
}
