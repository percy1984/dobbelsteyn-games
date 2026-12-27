import { Component, computed, input } from '@angular/core';
import { CityColor } from './city-cards';

/** Een teken per rol (1-8) en per kleur gebouw, zodat je nooit alleen op kleur hoeft te letten. */
const PATHS: Readonly<Record<string, string>> = {
  1: 'M12 2l3 9v3H9v-3zM6 14h12v2H6zM11 16h2v6h-2z',
  2: 'M2 8q10-5 20 0-1 9-6 9-3 0-4-3-1 3-4 3-5 0-6-9zM6 10q0 3 3 3 1-3-3-3zM18 10q-4 0-3 3 3 0 3-3z',
  3: 'M12 2l5 14H7zM3 17h18v3H3zM19 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z',
  4: 'M3 19V7l5 5 4-8 4 8 5-5v12z',
  5: 'M12 2q7 5 7 11v8H5v-8q0-6 7-11zM11 8v3H8v2h3v5h2v-5h3v-2h-3V8z',
  6: 'M9 2h6l-2 5q7 4 7 10 0 5-8 5t-8-5q0-6 7-10zM11 11v7h2v-7z',
  7: 'M2 12L12 3l10 9h-3v9h-5v-6h-4v6H5v-9z',
  8: 'M4 3h16v8q0 7-8 11-8-4-8-11zM11 6v4H8v2h3v5h2v-5h3v-2h-3V6z',
  purple: 'M12 2l3 7 7 .6-5.400 4.700L18.300 22 12 17.700 5.700 22l1.700-7.700L2 9.600 9 9z',
  crown: 'M3 19V7l5 5 4-8 4 8 5-5v12z',
  gold: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12z',
  card: 'M6 2h12v20H6zM8 4v16h8V4z',
};
const BY_COLOR: Readonly<Record<string, string>> = { yellow: '4', blue: '5', green: '6', red: '8' };

@Component({
  selector: 'dg-city-emblem',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path [attr.d]="path()" fill="currentColor" fill-rule="evenodd" />
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      width: 1em;
      height: 1em;
    }
  `,
})
export class CityEmblem {
  readonly kind = input.required<number | CityColor | 'crown' | 'gold' | 'card'>();
  protected readonly path = computed(() => PATHS[BY_COLOR[this.kind()] ?? this.kind()]);
}
