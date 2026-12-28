import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { manaText } from './commander-text';
import { CardInfo, CardState, describeCard, imageUrl } from './commander-view';

/** Een kaart met zijn vaste gegevens, los van de stand waarin hij stond. */
export interface CardDetailCard {
  readonly card: CardState;
  readonly info: CardInfo;
}

/** Een kaart groot, met alle tekst en hoe hij er nu bij ligt. */
@Component({
  imports: [NgOptimizedImage],
  selector: 'dg-commander-card-detail',
  template: `
    @if (info(); as info) {
      @if (image(); as src) {
        <img [ngSrc]="src" width="488" height="680" alt="" />
      }
      <div class="text">
        <p class="state">{{ state() }}</p>
        @if (note()) {
          <p>{{ note() }}</p>
        }
        <p>
          <strong>{{ info.name }}</strong>
          @if (cost()) {
            <span> ({{ cost() }})</span>
          }
          <br />{{ info.type }}
        </p>
        @if (info.text) {
          <p class="rules">{{ info.text }}</p>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: flex-start;
    }

    img {
      inline-size: min(100%, var(--cmd-detail, 15rem));
      block-size: auto;
      margin-inline: auto;
      border-radius: 4.5%;
    }

    .text {
      flex: 1 1 12rem;
      min-inline-size: 0;
      font-size: 0.875rem;
      overflow-wrap: anywhere;
    }

    p {
      margin: 0 0 0.5rem;
    }

    .state {
      font-weight: 700;
    }

    .rules {
      white-space: pre-line;
    }
  `,
})
export class CommanderCardDetail {
  private readonly i18n = inject(I18n);

  readonly card = input.required<CardState>();
  readonly info = input.required<CardInfo | null>();
  /** Hoe hij samenhangt met andere kaarten op tafel. */
  readonly note = input('');

  protected readonly state = computed(() => {
    const text = describeCard(this.i18n, this.card(), this.info());
    return text === this.info()?.name ? '' : text;
  });
  protected readonly cost = computed(() => {
    const cost = this.info()?.cost ?? '';
    return cost.includes('{') ? manaText(cost) : '';
  });
  protected readonly image = computed(() => {
    const path = this.info()?.image;
    return path ? imageUrl(path, 'normal') : null;
  });
}
