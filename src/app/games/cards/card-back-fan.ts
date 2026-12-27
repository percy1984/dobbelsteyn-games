import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CardPreferences } from './card-preferences';

/** Meer kaarten tekenen maakt de waaier niet duidelijker; het getal ernaast klopt altijd. */
const MAX_SHOWN = 20;
const MAX_TURN = 7;
const MAX_SPREAD = 50;

/**
 * De dichte hand van een speler: een kleine waaier van achterkanten, met het aantal. Schermlezers horen
 * altijd hoeveel kaarten het zijn. Maten: `--back` (kaartbreedte) en `--fan` (hoogste breedte).
 */
@Component({
  selector: 'dg-card-back-fan',
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .fan {
      --step: min(var(--back, 1rem) * 0.4, var(--fan, 3.5rem) / var(--gaps));
      position: relative;
      flex: none;
      inline-size: calc(var(--back, 1rem) * 1.35 + var(--step) * var(--gaps));
      block-size: calc(var(--back, 1rem) * 1.75);
    }
    .back {
      position: absolute;
      inset-block-start: calc(var(--back, 1rem) * 0.08);
      inset-inline-start: calc(50% - var(--back, 1rem) / 2);
      box-sizing: border-box;
      inline-size: var(--back, 1rem);
      block-size: calc(var(--back, 1rem) * 1.4);
      border: 1px solid #ffffff;
      border-radius: 0.125rem;
      background: #8c1d18 center / cover;
      box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5);
      transform: translate(
          calc(var(--step) * var(--t)),
          calc(var(--step) * var(--t) * var(--t) * var(--bend))
        )
        rotate(calc(var(--turn) * var(--t)));
    }
  `,
  template: `
    <span class="sr-only">{{
      i18n.t(count() === 1 ? 'cards.inHand.one' : 'cards.inHand', { count: count() })
    }}</span>
    @if (count() > 0) {
      <span
        class="fan"
        aria-hidden="true"
        [style.--gaps]="shape().gaps"
        [style.--turn]="shape().turn + 'deg'"
        [style.--bend]="shape().bend"
      >
        @for (offset of shape().offsets; track $index) {
          <span class="back" [style.--t]="offset" [style.background-image]="image()"></span>
        }
      </span>
    }
    @if (showCount()) {
      <span class="count" aria-hidden="true">{{ count() }}</span>
    }
  `,
})
export class CardBackFan {
  protected readonly i18n = inject(I18n);
  private readonly prefs = inject(CardPreferences);

  readonly count = input.required<number>();
  readonly showCount = input(true);

  protected readonly image = computed(() => {
    const url = this.prefs.backUrl();
    return url ? `url("${url}")` : null;
  });

  constructor() {
    void this.prefs.load();
  }

  protected readonly shape = computed(() => {
    const shown = Math.min(this.count(), MAX_SHOWN);
    const gaps = Math.max(1, shown - 1);
    const turn = Math.min(MAX_TURN, MAX_SPREAD / gaps);
    return {
      gaps,
      turn,
      bend: (turn * Math.PI) / 360,
      offsets: Array.from({ length: shown }, (_, index) => index - (shown - 1) / 2),
    };
  });
}
