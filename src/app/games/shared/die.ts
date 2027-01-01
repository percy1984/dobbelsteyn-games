import { Component, computed, effect, input, signal, untracked } from '@angular/core';

/** Per waarde de vakjes (rij, kolom) van de ogen in een raster van 3 bij 3. */
const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[1, 1]],
  2: [
    [0, 2],
    [2, 0],
  ],
  3: [
    [0, 2],
    [1, 1],
    [2, 0],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
};

/** Een dobbelsteen; zonder waarde een vraagteken. Alleen beeld: de tekst komt van de ouder. */
@Component({
  selector: 'dg-die',
  host: {
    'aria-hidden': 'true',
    '[class.rolling]': 'rolling()',
    '(animationend)': 'rolling.set(false)',
  },
  styles: `
    :host {
      display: block;
      width: var(--die-size, 3.25rem);
      aspect-ratio: 1;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }

    :host {
      filter: drop-shadow(0 0.125em 0.1875em rgb(0 0 0 / 0.45));
    }

    .side {
      fill: #cdbf9c;
    }

    .face {
      fill: #fffdf5;
    }

    .shine {
      fill: #ffffff;
      opacity: 0.7;
    }

    .face--unknown {
      fill: #e6dfcb;
    }

    /* Rolt binnen: tollen, neerkomen en nog even nastuiteren. */
    @media (prefers-reduced-motion: no-preference) {
      :host(.rolling) svg {
        animation: roll 620ms cubic-bezier(0.25, 0.9, 0.35, 1);
      }
    }

    @keyframes roll {
      0% {
        opacity: 0;
        transform: translate(-60%, -130%) rotate(-540deg) scale(0.7);
      }
      15% {
        opacity: 1;
      }
      58% {
        transform: translate(0, 0) rotate(20deg) scale(1.08);
      }
      74% {
        transform: translate(3%, -14%) rotate(-7deg);
      }
      100% {
        transform: none;
      }
    }

    .pip,
    text {
      fill: #1d1a12;
    }

    text {
      font-size: 34px;
      font-weight: 700;
    }
  `,
  template: `
    <svg viewBox="0 0 60 60" focusable="false">
      <rect class="side" x="2" y="6" width="56" height="54" rx="13" />
      <rect
        class="face"
        [class.face--unknown]="value() === null"
        x="2"
        y="2"
        width="56"
        height="53"
        rx="13"
      />
      <path class="shine" d="M6 15q0-9 9-9h30q9 0 9 9q-2-5-9-5H15q-7 0-9 5z" />
      @for (pip of pips(); track $index) {
        <circle
          class="pip"
          [attr.cx]="15.5 + pip[1] * 14.5"
          [attr.cy]="14.5 + pip[0] * 14"
          r="5.5"
        />
      }
      @if (value() === null) {
        <text x="30" y="41" text-anchor="middle">?</text>
      }
    </svg>
  `,
})
export class Die {
  readonly value = input.required<number | null>();
  /** Zo ja, dan rolt de steen elke keer dat deze waarde verandert (bijvoorbeeld het worpnummer). */
  readonly roll = input<unknown>(undefined);
  protected readonly rolling = signal(false);
  protected readonly pips = computed(() => PIPS[this.value() ?? 0] ?? []);

  constructor() {
    let previous: unknown;
    effect(() => {
      const roll = this.roll();
      if (roll !== previous && this.value() !== null) {
        untracked(() => this.rolling.set(true));
      }
      previous = roll;
    });
  }
}
