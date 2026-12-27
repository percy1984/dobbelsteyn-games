import { Component, computed, inject, input } from '@angular/core';
import { CardPreferences } from './card-preferences';

/** Meer kaarten tekenen maakt de waaier niet duidelijker; het getal ernaast klopt altijd. */
const MAX_SHOWN = 20;
const MAX_TURN = 7;
const MAX_SPREAD = 50;

/**
 * De dichte hand van een speler: een kleine waaier van achterkanten, met het aantal. Alleen beeld; zet het
 * aantal voor schermlezers er zelf bij. Maten: `--back` (kaartbreedte) en `--fan` (hoogste breedte).
 */
@Component({
  selector: 'dg-card-back-fan',
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1;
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
    @if (count() > 0) {
      <span
        class="fan"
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
      <span class="count">{{ count() }}</span>
    }
  `,
})
export class CardBackFan {
  private readonly prefs = inject(CardPreferences);

  readonly count = input.required<number>();
  /** Gewone speelkaarten hebben de achterkant die de speler koos; andere spellen een effen rug. */
  readonly standard = input(false);
  readonly showCount = input(true);

  protected readonly image = computed(() => {
    const url = this.standard() ? this.prefs.backUrl() : null;
    return url ? `url("${url}")` : null;
  });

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
