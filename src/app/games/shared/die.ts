import { Component, computed, input } from '@angular/core';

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
  host: { 'aria-hidden': 'true' },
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

    .face {
      fill: #fffdf5;
      stroke: #4a4436;
      stroke-width: 2;
    }

    .face--unknown {
      fill: #d9d4c5;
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
      <rect
        class="face"
        [class.face--unknown]="value() === null"
        x="2"
        y="2"
        width="56"
        height="56"
        rx="11"
      />
      @for (pip of pips(); track $index) {
        <circle class="pip" [attr.cx]="15 + pip[1] * 15" [attr.cy]="15 + pip[0] * 15" r="5.5" />
      }
      @if (value() === null) {
        <text x="30" y="42" text-anchor="middle">?</text>
      }
    </svg>
  `,
})
export class Die {
  readonly value = input.required<number | null>();
  protected readonly pips = computed(() => PIPS[this.value() ?? 0] ?? []);
}
