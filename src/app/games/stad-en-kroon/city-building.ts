import { Component, computed, input } from '@angular/core';
import { Building, colorOf } from './city-cards';

/** Een vlak van een tekening: de toon (zie de stijlen) en het pad. */
type Part = readonly [tone: 'w' | 's' | 'r' | 'e' | 'g' | 'd' | 'a', path: string];

// Bouwstenen. Het vak is 100 bij 100 en de grond ligt op y = 100.
const box = (x: number, y: number, w: number, h = 100 - y): string => `M${x} ${y}h${w}v${h}h${-w}z`;
const gable = (x: number, y: number, w: number, h: number): string =>
  `M${x - 3} ${y}L${x + w / 2} ${y - h}L${x + w + 3} ${y}z`;
/** De schaduwkant van zo'n dak. */
const shade = (x: number, y: number, w: number, h: number): string =>
  `M${x + w / 2} ${y - h}L${x + w + 3} ${y}H${x + w / 2}z`;
const hip = (x: number, y: number, w: number, h: number): string =>
  `M${x - 3} ${y}l${h} ${-h}h${w + 6 - 2 * h}l${h} ${h}z`;
const dome = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z`;
const disc = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** Kantelen op een muur van breedte w. */
const merlons = (x: number, y: number, w: number): string => {
  const n = Math.max(2, Math.round(w / 9));
  const step = (w + 4) / (2 * n - 1);
  return (
    `M${x - 2} ${y + 3}h${w + 4}v3h${-w - 4}z` +
    Array.from(
      { length: n },
      (_, i) => `M${x - 2 + i * 2 * step} ${y - 3}h${step}v7h${-step}z`,
    ).join('')
  );
};
/** Boogramen, naast elkaar. */
const arches = (x: number, y: number, n: number, gap: number, w = 6, h = 10): string =>
  Array.from(
    { length: n },
    (_, i) => `M${x + i * gap} ${y + h}v${-h + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z`,
  ).join('');
const door = (x: number, w: number, h: number): string => arches(x - w / 2, 100 - h, 1, 0, w, h);
const flag = (x: number, y: number): string => `M${x - 1} ${y}v-15l11 4-9 4v7z`;
const cross = (x: number, y: number): string =>
  `M${x - 1.2} ${y}v-5h-3v-2.400h3v-3.600h2.400v3.600h3v2.400h-3v5z`;

/**
 * De tekening per gebouw: w muur, s muur in de schaduw, r dak, e dak in de schaduw, g verlicht raam,
 * d deur of donker, a goud of ander detail. Elk gebouw heeft een eigen silhouet, zodat de stad ook
 * zonder kleur te lezen is.
 */
const ART: Readonly<Record<Building, readonly Part[]>> = {
  landgoed: [
    ['w', box(14, 62, 72)],
    ['s', box(66, 62, 20)],
    ['r', hip(14, 62, 72, 20)],
    ['r', gable(38, 56, 24, 20)],
    ['w', box(40, 55, 20, 12)],
    ['e', 'M24 42h6v-10h-6zM70 42h6v-10h-6z'],
    ['g', arches(20, 72, 2, 12) + arches(66, 72, 2, 10) + arches(47, 57, 1, 0)],
    ['d', door(50, 12, 20)],
  ],
  slot: [
    ['w', box(28, 58, 44)],
    ['w', box(12, 42, 20)],
    ['s', box(70, 34, 20)],
    ['r', gable(12, 42, 20, 26)],
    ['r', gable(70, 34, 20, 28)],
    ['e', shade(12, 42, 20, 26) + shade(70, 34, 20, 28)],
    ['r', merlons(32, 58, 38)],
    [
      'g',
      arches(19, 52, 1, 0) + arches(77, 46, 1, 0) + arches(77, 66, 1, 0) + arches(36, 70, 2, 22),
    ],
    ['d', door(51, 14, 22)],
  ],
  residentie: [
    ['w', box(8, 58, 84)],
    ['w', box(32, 46, 36)],
    ['s', box(76, 58, 16)],
    ['r', hip(8, 58, 24, 10) + hip(68, 58, 24, 10)],
    ['r', dome(50, 46, 19)],
    ['e', 'M50 27a19 19 0 0 1 19 19H56q3-10-6-19z'],
    ['a', flag(50, 28)],
    ['g', arches(13, 68, 2, 10) + arches(71, 68, 2, 10) + arches(37, 54, 3, 10)],
    ['d', door(50, 14, 24)],
    ['a', 'M30 72h40v3H30z'],
  ],
  kapel: [
    ['w', box(28, 64, 44)],
    ['s', box(58, 64, 14)],
    ['r', gable(28, 64, 44, 24)],
    ['e', shade(28, 64, 44, 24)],
    ['a', cross(50, 41)],
    ['g', disc(50, 57, 4.5) + arches(34, 74, 1, 0) + arches(60, 74, 1, 0)],
    ['d', door(50, 12, 20)],
  ],
  abdij: [
    ['w', box(34, 66, 56)],
    ['r', gable(34, 66, 56, 22)],
    ['w', box(12, 40, 24)],
    ['s', box(28, 40, 8)],
    ['r', gable(12, 40, 24, 24)],
    ['e', shade(12, 40, 24, 24) + shade(34, 66, 56, 22)],
    ['a', cross(24, 17)],
    ['g', arches(20, 46, 1, 0, 8, 12) + arches(46, 74, 4, 11)],
    ['d', door(24, 11, 20)],
  ],
  priorij: [
    ['w', box(8, 70, 84)],
    ['r', hip(8, 70, 84, 11)],
    ['w', box(38, 44, 24)],
    ['s', box(54, 44, 8, 26)],
    ['r', gable(38, 44, 24, 26)],
    ['e', shade(38, 44, 24, 26)],
    ['a', cross(50, 19)],
    ['g', disc(50, 54, 5)],
    ['d', arches(13, 78, 3, 11, 8, 22) + arches(57, 78, 3, 11, 8, 22)],
    ['d', door(50, 11, 24)],
  ],
  basiliek: [
    ['w', box(20, 58, 60)],
    ['w', box(8, 38, 15)],
    ['s', box(77, 38, 15)],
    ['r', gable(8, 38, 15, 24) + gable(77, 38, 15, 24)],
    ['w', box(36, 46, 28, 12)],
    ['r', dome(50, 46, 20)],
    ['e', 'M50 26a20 20 0 0 1 20 20H57q3-12-7-20z' + shade(77, 38, 15, 24)],
    ['a', cross(50, 27) + cross(15.5, 15) + cross(84.5, 15)],
    [
      'g',
      arches(12, 46, 1, 0) +
        arches(81, 46, 1, 0) +
        arches(40, 48, 3, 7.5, 4, 8) +
        arches(27, 68, 2, 9) +
        arches(58, 68, 2, 9),
    ],
    ['d', door(50, 14, 26)],
  ],
  herberg: [
    ['w', box(24, 60, 50)],
    ['s', box(62, 60, 12)],
    ['r', gable(24, 60, 50, 28)],
    ['e', shade(24, 60, 50, 28) + 'M60 44h7V28h-7z'],
    ['d', 'M24 76h50v2.500H24zM36 60h2.500v40H36zM58 60h2.500v40h-2.500z'],
    ['g', box(28, 65, 6, 8) + box(64, 65, 6, 8) + box(44, 64, 10, 9) + disc(49, 48, 4.5)],
    ['d', door(48, 12, 20)],
    ['a', 'M76 66h10v2H76zM80 68h2v3h-2zM76 71h11v10H76z'],
  ],
  markthal: [
    ['w', box(8, 62, 84)],
    ['s', box(76, 62, 16)],
    ['r', hip(8, 62, 84, 20)],
    ['r', box(42, 34, 16, 10)],
    ['r', gable(42, 34, 16, 12)],
    ['e', 'M8 74h12v8H8zM32 74h12v8H32zM56 74h12v8H56zM80 74h12v8H80z'],
    ['a', 'M20 74h12v8H20zM44 74h12v8H44zM68 74h12v8H68z' + flag(50, 23)],
    ['d', arches(12, 85, 5, 16, 11, 15)],
  ],
  bakkerij: [
    ['w', box(18, 62, 58)],
    ['r', gable(18, 62, 58, 22)],
    ['e', shade(18, 62, 58, 22)],
    ['s', box(62, 26, 12, 36)],
    ['d', 'M60 24h16v4H60z'],
    ['a', disc(68, 17, 4) + disc(74, 10, 5)],
    ['g', dome(34, 86, 9) + box(56, 72, 13, 12)],
    ['d', door(48, 11, 20) + 'M54 84h17v3H54z'],
  ],
  weverij: [
    ['w', box(20, 54, 42)],
    ['r', gable(20, 54, 42, 28)],
    ['e', shade(20, 54, 42, 28)],
    ['s', box(62, 74, 30)],
    ['r', 'M60 74l34 0-6-12H60z'],
    ['g', box(28, 60, 9, 10) + box(45, 60, 9, 10) + disc(41, 43, 4)],
    ['a', 'M68 80h8v16q-4 3-8 0zM80 80h8v12q-4 3-8 0z'],
    ['d', door(41, 12, 22)],
  ],
  werf: [
    ['w', box(8, 66, 36)],
    ['r', gable(8, 66, 36, 18)],
    ['e', shade(8, 66, 36, 18)],
    ['d', 'M52 100V26h4v74zM54 26l32 10v3L54 31zM82 38h2v20h-2zM52 52l16-20 3 2-16 21z'],
    ['a', 'M76 58h14v12H76z'],
    ['r', 'M56 84h40q-3 16-12 16H66q-8 0-10-16z'],
    ['g', box(14, 74, 8, 9)],
    ['d', door(33, 11, 20)],
  ],
  gildehuis: [
    ['w', box(26, 50, 48)],
    ['s', box(62, 50, 12)],
    ['r', 'M24 52V42h8V32h8V22h20v10h8v10h8v10z'],
    ['e', 'M50 22h10v10h8v10h8v10H50z'],
    ['a', flag(50, 22) + 'M24 66h52v2.500H24zM24 50h52v3H24z'],
    [
      'g',
      arches(45, 34, 1, 0, 10, 12) +
        arches(32, 54, 3, 14, 8, 10) +
        arches(32, 72, 1, 0, 8, 12) +
        arches(60, 72, 1, 0, 8, 12),
    ],
    ['d', door(50, 13, 24)],
  ],
  wachthuis: [
    ['w', box(34, 48, 32)],
    ['s', box(56, 48, 10)],
    ['r', merlons(34, 48, 32)],
    ['e', 'M30 78h40v3H30z'],
    ['a', flag(50, 46)],
    ['g', arches(47, 60, 1, 0)],
    ['d', door(50, 12, 18)],
  ],
  gevang: [
    ['w', box(16, 52, 68)],
    ['s', box(68, 52, 16)],
    ['r', merlons(16, 52, 68)],
    ['d', box(24, 62, 12, 12) + box(44, 62, 12, 12) + box(64, 62, 12, 12)],
    [
      'a',
      'M27 62h1.800v12H27zM31.500 62h1.800v12h-1.800zM47 62h1.800v12H47zM51.500 62h1.800v12h-1.800zM67 62h1.800v12H67zM71.500 62h1.800v12h-1.800z',
    ],
    ['d', door(50, 14, 20)],
  ],
  arsenaal: [
    ['w', box(10, 60, 80)],
    ['r', hip(10, 60, 80, 16)],
    ['w', box(36, 44, 28)],
    ['s', box(56, 44, 8)],
    ['r', merlons(36, 44, 28)],
    ['a', 'M43 52h14v8q0 7-7 10-7-3-7-10z'],
    ['g', arches(16, 72, 2, 10) + arches(68, 72, 2, 10)],
    ['d', door(50, 16, 22)],
  ],
  burcht: [
    ['w', box(20, 56, 60)],
    ['w', box(34, 32, 32)],
    ['s', box(56, 32, 10, 30)],
    ['w', box(8, 46, 18)],
    ['s', box(74, 46, 18)],
    ['r', merlons(34, 32, 32) + merlons(8, 46, 18) + merlons(74, 46, 18)],
    ['e', merlons(26, 62, 48)],
    ['a', flag(50, 30) + flag(17, 44)],
    ['g', arches(41, 42, 2, 12) + arches(14, 58, 1, 0) + arches(80, 58, 1, 0)],
    ['d', door(50, 16, 24)],
  ],
  sterrenwacht: [
    ['w', box(32, 54, 36)],
    ['s', box(56, 54, 12)],
    ['r', box(28, 50, 44, 6)],
    ['r', dome(50, 50, 20)],
    ['e', 'M50 30a20 20 0 0 1 20 20H58q3-12-8-20z'],
    ['a', 'M52 44l24-22 5 5-24 22z'],
    ['g', arches(38, 64, 2, 17, 7, 11)],
    ['d', door(50, 12, 20)],
  ],
  boekenzaal: [
    ['s', box(14, 62, 72)],
    ['w', box(8, 92, 84) + box(16, 58, 8) + box(32, 58, 8) + box(60, 58, 8) + box(76, 58, 8)],
    ['r', box(8, 52, 84, 7)],
    ['r', gable(10, 52, 80, 22)],
    ['e', shade(10, 52, 80, 22)],
    ['a', 'M40 48V40q5-3 10 0 5-3 10 0v8q-5-3-10 0-5-3-10 0z'],
    ['g', arches(25, 68, 1, 0, 6, 14) + arches(69, 68, 1, 0, 6, 14)],
    ['d', door(50, 14, 32)],
  ],
  werkplaats: [
    ['w', box(12, 62, 76)],
    ['r', 'M10 62V42l24 20V42l24 20V42l32 20z'],
    ['e', box(70, 24, 11, 30)],
    ['a', disc(30, 78, 9)],
    ['d', disc(30, 78, 4) + door(52, 14, 24)],
    ['g', box(66, 72, 15, 12)],
  ],
  pandjeshuis: [
    ['w', box(26, 50, 42)],
    ['s', box(56, 50, 12)],
    ['r', gable(26, 50, 42, 28)],
    ['e', shade(26, 50, 42, 28)],
    ['d', 'M68 56h16v2.500H68z'],
    ['a', disc(76, 64, 4) + disc(71, 72, 4) + disc(81, 72, 4)],
    ['g', arches(33, 58, 2, 20, 8, 11) + disc(47, 38, 4)],
    ['d', door(47, 13, 22)],
  ],
  vesting: [
    ['w', box(6, 62, 88)],
    ['w', box(6, 48, 22)],
    ['s', box(72, 48, 22)],
    ['r', merlons(6, 48, 22) + merlons(72, 48, 22) + merlons(32, 62, 36)],
    ['e', 'M6 82h88v3H6z'],
    ['g', arches(14, 60, 1, 0) + arches(80, 60, 1, 0)],
    ['d', door(50, 22, 28)],
    ['a', 'M44 76h1.800v24H44zM49 73h1.800v27H49zM54 76h1.800v24H54z'],
  ],
  doolhof: [
    ['r', 'M8 62h84v38h-8V70H16v30H8z'],
    ['e', 'M22 76h56v24h-7V83H29v17h-7z'],
    ['r', 'M36 88h12v12H36zM56 88h9v12h-9z'],
    ['w', box(46, 40, 8, 24)],
    ['a', disc(50, 36, 7)],
    ['g', disc(50, 36, 3)],
  ],
  schatkamer: [
    ['w', box(18, 48, 64)],
    ['s', box(68, 48, 14)],
    ['r', box(14, 40, 72, 9)],
    ['r', gable(24, 40, 52, 16)],
    ['e', shade(24, 40, 52, 16)],
    ['a', disc(50, 76, 17)],
    ['d', disc(50, 76, 12)],
    ['a', 'M48.500 66h3v20h-3zM40 74.500h20v3H40z' + disc(50, 33, 3)],
  ],
  stadspoort: [
    ['w', box(24, 50, 52)],
    ['w', box(8, 34, 22)],
    ['s', box(70, 34, 22)],
    ['r', gable(8, 34, 22, 26) + gable(70, 34, 22, 26)],
    ['e', shade(8, 34, 22, 26) + shade(70, 34, 22, 26)],
    ['r', merlons(32, 50, 36)],
    ['g', arches(16, 46, 1, 0) + arches(78, 46, 1, 0) + arches(41, 58, 3, 7, 4, 7)],
    ['d', door(50, 24, 32)],
    ['a', 'M43 72h2v28h-2zM49 69h2v31h-2zM55 72h2v28h-2z'],
  ],
};

/** De tekening van een gebouw. Alleen beeld: naam, kleur en prijs staan er als tekst bij. */
@Component({
  selector: 'dg-city-building',
  host: { 'aria-hidden': 'true', '[class]': "'tint-' + color()" },
  styles: `
    :host {
      --roof: #d9a514;
      --roof-dark: #a87400;
      display: block;
      aspect-ratio: 1;
    }
    :host(.tint-blue) {
      --roof: #3f86e0;
      --roof-dark: #245bab;
    }
    :host(.tint-green) {
      --roof: #41a04e;
      --roof-dark: #27733a;
    }
    :host(.tint-red) {
      --roof: #d8493c;
      --roof-dark: #9d2920;
    }
    :host(.tint-purple) {
      --roof: #9460d6;
      --roof-dark: #653aa3;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      overflow: visible;
    }
    .w {
      fill: #f6e6c4;
    }
    .s {
      fill: #d9bf92;
    }
    .r {
      fill: var(--roof);
    }
    .e {
      fill: var(--roof-dark);
    }
    .g {
      fill: #ffb52e;
    }
    .d {
      fill: #4a2c17;
    }
    .a {
      fill: #ffdf7a;
    }
  `,
  template: `
    <svg viewBox="0 0 100 100" focusable="false">
      @for (part of parts(); track $index) {
        <path [attr.class]="part[0]" [attr.d]="part[1]" />
      }
    </svg>
  `,
})
export class CityBuilding {
  readonly card = input.required<Building>();
  protected readonly color = computed(() => colorOf(this.card()));
  protected readonly parts = computed(() => ART[this.card()]);
}
