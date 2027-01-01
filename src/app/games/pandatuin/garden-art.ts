import { Component, computed, input } from '@angular/core';

/** Een gekleurd vlak: vulkleur en pad. De tekeningen zijn 48 bij 48. */
type Part = readonly [string, string];

const n = (value: number): string => String(Math.round(value * 100) / 100);
/** Cirkel of ellips. */
const dot = (x: number, y: number, rx: number, ry = rx): string =>
  `M${n(x - rx)} ${n(y)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;
/** Afgeronde rechthoek. */
const box = (x: number, y: number, w: number, h: number, r = 2): string =>
  `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}q${r} 0 ${r} ${r}v${n(h - 2 * r)}q0 ${r} ${-r} ${r}h${n(2 * r - w)}q${-r} 0 ${-r} ${-r}v${n(2 * r - h)}q0 ${-r} ${r} ${-r}z`;

const CLOUD = 'M12 32a8 8 0 0 1 0-16 11 11 0 0 1 21-3.500 9.500 9.500 0 0 1 2.500 19.500z';
const cloud = (top: string, shade: string): Part[] => [
  [shade, CLOUD],
  [top, 'M12 28a7 7 0 0 1 0-12 11 11 0 0 1 21-3.500 9 9 0 0 1 8 13q-3 3-8 2.500z'],
];
const DROP = 'q4.500 5.500 4.500 8a4.500 4.500 0 0 1-9 0q0-2.500 4.500-8z';
const stalk = (x: number, color: string, light: string): Part[] => [
  [color, [6, 17, 28].map((y) => box(x, y, 7, 10)).join('')],
  [light, [7.5, 18.5, 29.5].map((y) => box(x + 1.3, y, 1.8, 7, 0.9)).join('')],
];

const pandaHead: readonly Part[] = [
  ['#22222a', dot(10.5, 12.5, 7.5) + dot(37.5, 12.5, 7.5)],
  ['#d9dce4', dot(24, 27, 19, 17.5)],
  ['#ffffff', dot(24, 25.5, 18.5, 16.5)],
  ['#22222a', 'M10 29q-2-7 5-9t6 4-3 9-8-4zM38 29q2-7-5-9t-6 4 3 9 8-4z'],
  ['#ffffff', dot(16.8, 25.5, 2.2) + dot(31.2, 25.5, 2.2)],
  ['#22222a', 'M20.500 31.500q3.500-2 7 0-1 3.500-3.500 3.500t-3.500-3.500z'],
  ['#ff9fb2', dot(10.5, 33, 3, 2) + dot(37.5, 33, 3, 2)],
];
const gardenerHead: readonly Part[] = [
  ['#3f7fc4', 'M8 48q1-10 16-10t16 10z'],
  ['#e8a977', dot(24, 28, 11.5, 12)],
  ['#5b3a22', 'M13 31q2 11 11 11t11-11q-3 4-11 3.500T13 31z'],
  ['#22222a', dot(19.5, 27, 1.7) + dot(28.5, 27, 1.7)],
  ['#f0c38f', dot(24, 31, 2.6, 2)],
  ['#d29a2b', dot(24, 19.5, 22, 6)],
  ['#ffd873', dot(24, 18, 22, 5.5)],
  ['#ffe59d', 'M12 17.500Q12.500 4 24 4t12 13.500q-12 4-24 0z'],
  ['#d5432f', 'M12 14q12 4.500 24 0l.2 4q-12 4-24.400 0z'],
];

export const ART = {
  panda: pandaHead,
  gardener: gardenerHead,
  plots: [
    ['#4b2f17', 'M24 10l19 10.500v14L24 46 5 34.500v-14z'],
    ['#7a4d24', 'M24 41.500L5 30.500v4L24 46l19-11.500v-4z'],
    ['#78c04f', 'M24 4l19 10.500v11L24 36.500 5 25.500v-11z'],
    ['#a5e070', 'M24 4l19 10.500-19 11-19-11z'],
    ['#4d9a35', 'M17 18l2-6 2 6zM28 15l2-7 2 7zM24 22l1.500-5 1.500 5z'],
  ],
  channel: [
    ['#8a6a45', 'M4 12q10-9 20 0t20 0v24q-10 9-20 0T4 36z'],
    ['#2b86d6', 'M4 16q10-9 20 0t20 0v16q-10 9-20 0T4 32z'],
    ['#6cc3ff', 'M4 16q10-9 20 0t20 0v4q-10 9-20 0T4 20z'],
    ['#d6f1ff', 'M8 26q6-4 12 0v2q-6-4-12 0zM26 31q6 4 12 0v2q-6 4-12 0z'],
  ],
  goal: [
    ['#b9472f', box(7, 7, 27, 37, 4)],
    ['#fff6dc', box(13, 4, 28, 37, 4)],
    ['#5fae3c', 'M27 9l10 5.500v10L27 30l-10-5.500v-10z'],
    ['#a5e070', 'M27 9l10 5.500-10 6-10-6z'],
    ['#c9b98d', box(17, 33, 20, 3, 1.5)],
  ],
  sun: [
    [
      '#ffb31f',
      'M24 2l4 8h-8zM24 46l4-8h-8zM2 24l8-4v8zM46 24l-8-4v8zM8.500 8.500l8.500 3-5.500 5.500zM39.500 8.500l-8.500 3 5.500 5.500zM8.500 39.500l8.500-3-5.500-5.500zM39.500 39.500l-8.500-3 5.500-5.500z',
    ],
    ['#ffc93a', dot(24, 24, 12.5)],
    ['#ffe894', dot(21.5, 21, 7)],
  ],
  rain: [...cloud('#dcecff', '#9dbde0'), ['#4fb4ff', `M13 34${DROP}M25 36${DROP}M36 34${DROP}`]],
  wind: [
    [
      '#8fe3e6',
      'M3 15h24a4.500 4.500 0 1 0-4.500-4.500h-4.500a9 9 0 1 1 9 9H3zM3 29h23a7.500 7.500 0 1 1-7.500 7.500h4.500a3 3 0 1 0 3-3H3z',
    ],
    ['#e5ffff', 'M6 22h31a4 4 0 1 0-4-4h-4a8 8 0 1 1 8 8H6z'],
  ],
  storm: [...cloud('#a9a4cf', '#6f6a9c'), ['#ffd23f', 'M26 24h9l-5 8h6L21 47l4-11h-6z']],
  clouds: [
    ['#a9c3dc', 'M26 22a8 8 0 0 1 8-12 8 8 0 0 1 8 14z'],
    ...cloud('#ffffff', '#c3d5e8').map(([fill, d]): Part => [
      fill,
      d.replace(/^M12 (\d+)/, (_, y) => `M11 ${Number(y) + 8}`),
    ]),
  ],
  choice: [
    ['#5d3fa8', box(5, 7, 38, 38, 9)],
    ['#9673ee', box(5, 4, 38, 37, 9)],
    [
      '#ffffff',
      'M16 17q0-8 8-8t8 7.500q0 4.500-4 6.500-2 1-2 3.500h-4.500q0-5 3.500-7 2.500-1.300 2.500-3.200 0-3-3.500-3T20.500 17zM21.300 29.500h5v5h-5z',
    ],
  ],
  watershed: [
    ['#1f6fc0', 'M24 3q16 19 16 28a16 16 0 0 1-32 0q0-9 16-28z'],
    ['#55b6ff', 'M24 7q12 16 12 23a12.500 12.500 0 0 1-25 0q0-7 13-23z'],
    ['#d6f1ff', 'M16 30q0 7 7 9-10 1-10-8 0-4 4-9-1 4-1 8z'],
  ],
  fertilizer: [
    ['#8a5a2b', 'M14 14q-9 10-9 20 0 11 19 11t19-11q0-10-9-20z'],
    ['#b98046', 'M15 14q-7 10-7 18 0 9 14 9 8-12 3-27z'],
    ['#8a5a2b', 'M12 5q12 5 24 0l-3 8H15z'],
    ['#ffd873', box(12, 12, 24, 4, 2)],
    ['#8fe05a', 'M24 37V27q-8 0-8-7 8 0 8 6 0-7 8-7 0 8-7 8.500V37z'],
  ],
  enclosure: [
    ['#7d5228', box(3, 20, 42, 5, 1) + box(3, 33, 42, 5, 1)],
    [
      '#c99255',
      'M6 16l4.500-7 4.500 7v28H6zM19.500 16l4.500-7 4.500 7v28h-9zM33 16l4.500-7 4.500 7v28h-9z',
    ],
    ['#e6b87d', 'M6 16l4.500-7v35H6zM19.500 16l4.500-7v35h-4.500zM33 16l4.500-7v35H33z'],
  ],
  bamboo: [
    ...stalk(12, '#3f8f2e', '#8fd46a'),
    ...stalk(27, '#3f8f2e', '#8fd46a'),
    ['#62b843', 'M19 16q10-9 14-4-5 6-14 4zM12 27Q3 20 1 26q5 5 11 1z'],
  ],
} as const satisfies Record<string, readonly Part[]>;
export type ArtName = keyof typeof ART;

/** De tekening als groep, voor gebruik binnen de kaart. */
@Component({
  // Een attribuut op een svg-groep: een eigen element kan binnen een tekening niet.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'g[dgGardenArt]',
  template: `@for (part of parts(); track $index) {
    <svg:path [attr.d]="part[1]" [attr.fill]="part[0]" />
  }`,
})
export class GardenParts {
  readonly name = input.required<ArtName>({ alias: 'dgGardenArt' });
  protected readonly parts = computed<readonly Part[]>(() => ART[this.name()]);
}

/** Gekleurde tekening voor acties, weer en verbeteringen. Alleen beeld: de tekst staat ernaast. */
@Component({
  selector: 'dg-garden-art',
  imports: [GardenParts],
  template: `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <g [dgGardenArt]="name()"></g>
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      inline-size: 1em;
      block-size: 1em;
      overflow: visible;
    }
  `,
})
export class GardenArt {
  readonly name = input.required<ArtName>();
}
