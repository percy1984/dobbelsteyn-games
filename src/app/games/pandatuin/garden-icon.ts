import { Component, computed, input } from '@angular/core';

/** Tekens van 24 bij 24 voor acties, weer en verbeteringen. */
export const ICONS = {
  plots:
    'M12 1l9.500 5.500v11L12 23l-9.500-5.500v-11zM12 3.500L4.700 7.700v8.600L12 20.500l7.300-4.200V7.700z',
  channel: 'M2 6q5-5 10 0t10 0v4q-5 5-10 0T2 10zM2 14q5-5 10 0t10 0v4q-5 5-10 0t-10 0z',
  gardener: 'M12 2l10 7H2zM7 10h10v2a5 5 0 0 1-10 0zM4 22q0-5 8-5t8 5z',
  panda:
    'M5 3a4 4 0 0 0-2 7 9 9 0 0 0 9 12 9 9 0 0 0 9-12 4 4 0 0 0-4-7l-2 1a10 10 0 0 0-6 0L7 3zM8 10a2.200 3 0 1 0 .1 0zM16 10a2.200 3 0 1 0 .1 0zM12 16l2 2h-4z',
  goal: 'M5 2h14v20H5zM8 6v2h8V6zm0 4v2h8v-2zm0 4v2h5v-2z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM3.500 5l1.400-1.400 2.900 2.900L6.400 7.900zM16.200 17.500l1.400-1.400 2.900 2.900-1.400 1.400zM19.100 3.600L20.500 5l-2.900 2.900-1.400-1.400zM6.400 16.100l1.400 1.400-2.900 2.900L3.500 19z',
  rain: 'M6 13a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.500 4.500 0 0 1 1 9zM6 15h2l-1 4H5zM11 15h2l-1 6h-2zM16 15h2l-1 4h-2z',
  wind: 'M2 8h12a2 2 0 1 0-2-2h-2a4 4 0 1 1 4 4H2zM2 12h16a4 4 0 1 1-4 4h2a2 2 0 1 0 2-2H2z',
  storm: 'M6 13a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.500 4.500 0 0 1 1 9h-3l1-3h-5l-3 6h4l-2 7 7-8h-4z',
  clouds: 'M6 20a5 5 0 0 1 0-10 7 7 0 0 1 13-1 5.500 5.500 0 0 1 0 11z',
  choice:
    'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zM11 17h2v2.500h-2zM8 9a4 4 0 1 1 6 3.500q-1 .7-1 2.500h-2q0-3 2-4.200A2 2 0 1 0 10 9z',
  watershed: 'M12 1q8 10 8 14a8 8 0 0 1-16 0q0-4 8-14z',
  fertilizer: 'M8 2h8l-2 4q6 4 6 10 0 6-8 6t-8-6Q4 10 10 6zM11 10v3H8v2h3v3h2v-3h3v-2h-3v-3z',
  enclosure:
    'M3 6l2-3 2 3v3h3V6l2-3 2 3v3h3V6l2-3 2 3v15h-4v-4h-3v4h-4v-4H7v4H3zM7 11v4h3v-4zM14 11v4h3v-4z',
  bamboo: 'M8 1h8v6H8zM8 9h8v6H8zM8 17h8v6H8z',
} as const;
export type IconName = keyof typeof ICONS;

@Component({
  selector: 'dg-garden-icon',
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
export class GardenIcon {
  readonly name = input.required<IconName>();
  protected readonly path = computed(() => ICONS[this.name()]);
}
