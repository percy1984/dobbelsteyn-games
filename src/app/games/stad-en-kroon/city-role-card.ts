import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { CityEmblem } from './city-emblem';

/** De kleur van elke rol (index 0 is de achterkant): op de kaart en in de rij met rollen. */
export const ROLE_COLORS: readonly string[] = [
  '#26407c',
  '#8a2140',
  '#1f6164',
  '#5a36ad',
  '#a06400',
  '#2460b0',
  '#22713a',
  '#94511c',
  '#a82c22',
];

const SHOULDERS = 'M8 130q0-36 42-38 42 2 42 38z';
const HEAD = 'M31 58q0-22 19-22t19 22-19 27-19-27z';
const FACE: readonly (readonly [string, string])[] = [
  [
    '#2b1a12',
    'M40 58a2.500 3 0 1 0 5 0 2.500 3 0 1 0-5 0zM55 58a2.500 3 0 1 0 5 0 2.500 3 0 1 0-5 0z',
  ],
];

/** Het portret per rol: kleur en pad, van achter naar voor. Het vak is 100 bij 130. */
const PORTRAITS: Readonly<Record<number, readonly (readonly [string, string])[]>> = {
  1: [
    ['#33203a', SHOULDERS],
    ['#46304f', 'M50 20q34 4 31 48-2 24-13 32H32Q21 92 19 68 16 24 50 20z'],
    ['#2c1b33', 'M50 20q34 4 31 48-2 24-13 32h-8q16-16 12-42-4-26-22-38z'],
    ['#0e0711', 'M50 36q20 4 19 30-1 20-19 26-18-6-19-26-1-26 19-30z'],
    ['#ffd75e', 'M37 62l10 4-9 3zM63 62l-10 4 9 3z'],
    ['#e8eef7', 'M79 62l6 40H73z'],
    ['#aab6c8', 'M79 62l6 40h-6z'],
    ['#ffc53d', 'M66 102h26v5H66z'],
    ['#6b3a1d', 'M76 107h6v15h-6z'],
  ],
  2: [
    ['#1c4547', SHOULDERS],
    ['#f0bd92', HEAD],
    ['#12292c', 'M29 50h42v14q-7 5-13 1-4-4-8-4t-8 4q-6 4-13-1z'],
    ['#fff', 'M38 57l8 1.500-4 4zM62 57l-8 1.500 4 4z'],
    ['#2b7073', 'M50 24q28 0 27 32l-5 2Q68 42 50 42T28 58l-5-2q-1-32 27-32z'],
    ['#7a3b22', 'M42 74q9 5 17-3-5 10-17 3z'],
    ['#a8702f', 'M66 98q-10 6-10 17 0 14 18 14t18-14q0-11-10-17l4-8H62z'],
    ['#7c4e1c', 'M62 94h22v4H62z'],
    ['#ffd75e', 'M67 114a7 7 0 1 0 14 0 7 7 0 1 0-14 0z'],
  ],
  3: [
    ['#4a2c94', SHOULDERS],
    ['#f3cda6', HEAD],
    ...FACE,
    ['#eef0fa', 'M31 64q8 8 19 6 11 2 19-6 2 34-19 50-21-16-19-50z'],
    ['#c9cde6', 'M50 70q11 2 19-6 2 34-19 50z'],
    ['#6a45c8', 'M54 0q2 26 16 46H30Q44 30 54 0z'],
    ['#4f2fa3', 'M54 0q2 26 16 46H52q4-22 2-46z'],
    ['#7e5be0', 'M16 46q34-10 68 0 2 6-4 7-30-8-60 0-6-1-4-7z'],
    [
      '#ffd75e',
      'M47 28l1.500 4 4 .3-3 2.700 1 4-3.500-2.200-3.500 2.200 1-4-3-2.700 4-.3zM31 43h38l2 4q-21-5-42 0z',
    ],
    ['#9ff3ff', 'M76 104a9 9 0 1 0 18 0 9 9 0 1 0-18 0z'],
    ['#e8feff', 'M79 101a3 3 0 1 0 6 0 3 3 0 1 0-6 0z'],
  ],
  4: [
    ['#b3261f', SHOULDERS],
    ['#fff6e3', 'M22 104q28-22 56 0-6 16-28 16t-28-16z'],
    ['#33210a', 'M32 106l2 5 2-5zM43 110l2 5 2-5zM55 110l2 5 2-5zM65 106l2 5 2-5z'],
    ['#f1c39a', HEAD],
    ...FACE,
    ['#6b3d1a', 'M31 62q6 8 12 6 7-4 14 0 6 2 12-6 1 30-19 34-20-4-19-34z'],
    ['#f1c39a', 'M44 75q6 4 12 0-6 7-12 0z'],
    ['#ffc53d', 'M27 46L23 18l15 13L50 10l12 21 15-13-4 28z'],
    ['#d98f06', 'M27 46l-.6-5h47.200L73 46z'],
    ['#e0402f', 'M46 36a4 4 0 1 0 8 0 4 4 0 1 0-8 0z'],
    [
      '#5cc5ff',
      'M31 36a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0zM64 36a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0z',
    ],
  ],
  5: [
    ['#1c4c92', SHOULDERS],
    ['#ffd75e', 'M40 92h7v38h-9zM53 92h7l2 38h-9z'],
    ['#f4cfa9', HEAD],
    ...FACE,
    ['#8a4a2e', 'M43 73q7 5 14 0-7 8-14 0z'],
    ['#fdf7e8', 'M50 2q23 20 20 46H30Q27 22 50 2z'],
    ['#dcd3bd', 'M50 2q23 20 20 46H58Q62 22 50 2z'],
    ['#ffc53d', 'M29 42h42v6H29zM47.500 14h5v7h7v5h-7v12h-5V26h-7v-5h7z'],
    ['#c98a1c', 'M84 130V66h4v64z'],
    ['#ffc53d', 'M86 68q-10-2-8-12 3-8 11-5 7 4 3 11l-4-1q2-4-1-6-4-1-5 3-1 5 5 5z'],
  ],
  6: [
    ['#1f6a38', SHOULDERS],
    ['#f6e6c4', 'M36 94l14 14 14-14 4 8-18 18-18-18z'],
    ['#eebb8e', HEAD],
    ...FACE,
    ['#5a3216', 'M50 68q-6-3-14 3 6 5 14 0 8 5 14 0-8-6-14-3z'],
    ['#a3522f', 'M44 76q6 4 12 0-6 6-12 0z'],
    ['#2f8c4c', 'M24 46q-4-22 26-24 32 0 29 18-14 2-22 4-20 4-33 2z'],
    ['#226b39', 'M26 47q24 1 51-7l-3 6q-22 8-46 6z'],
    ['#ffd75e', 'M68 28q4-20 22-22-2 18-18 24z'],
    ['#ffc53d', 'M68 116a13 4.500 0 1 0 26 0v10a13 4.500 0 1 1-26 0z'],
    [
      '#ffe48f',
      'M68 116a13 4.500 0 1 0 26 0 13 4.500 0 1 0-26 0zM70 106a11 4 0 1 0 22 0 11 4 0 1 0-22 0z',
    ],
    ['#e09a10', 'M68 120q13 8 26 0v2q-13 8-26 0z'],
  ],
  7: [
    ['#8a4b1c', SHOULDERS],
    ['#f6e6c4', 'M34 96h32l-4 34H38z'],
    ['#d99a6c', HEAD],
    ...FACE,
    ['#3b2212', 'M31 56q-2-16 6-20h26q8 4 6 20l-5-10H36z'],
    ['#7a3d22', 'M43 73q7 5 14 0-7 8-14 0z'],
    ['#e9a13b', 'M22 44q2-4 8-4 0-20 20-20t20 20q6 0 8 4-28 6-56 0z'],
    ['#b9741b', 'M30 40q20 5 40 0v-5q-20 5-40 0z'],
    ['#6b3d1a', 'M80 68h5v56h-5z'],
    ['#cdd6e3', 'M68 62h28v13H68z'],
    ['#93a0b3', 'M68 69h28v6H68z'],
    ['#5cc5ff', 'M6 100l26-8 5 14-26 9z'],
    ['#e6f6ff', 'M11 103l18-6 1 3-18 6zM13 108l12-4 1 3-12 4z'],
  ],
  8: [
    ['#7d8aa0', SHOULDERS],
    ['#a9b5c7', 'M8 130q0-30 24-36l6 36zM92 130q0-30-24-36l-6 36z'],
    ['#b3261f', 'M38 94h24l-3 36H41z'],
    ['#e5b088', HEAD],
    ...FACE,
    ['#4a2a15', 'M36 72q14-4 28 0-2 12-14 14-12-2-14-14z'],
    ['#cdd6e3', 'M27 70V48q2-28 23-28t23 28v22l-9-2V54H53v14h-6V54H36v14z'],
    ['#93a0b3', 'M50 20q21 0 23 28v22l-9-2V54h-8q2-22-6-34z'],
    ['#ffc53d', 'M27 48h46v5H27z'],
    ['#e0402f', 'M46 22Q40 2 64 2q26 2 26 30-10-16-26-16-10 0-12 6z'],
    ['#b3261f', 'M52 22q2-6 12-6 16 0 26 16-4 2-8 0-10-10-22-10z'],
  ],
};

/** Een rol als karakterkaart: portret, nummer en naam. Vult het vak; rol 0 is een dichte kaart. */
@Component({
  selector: 'dg-city-role-card',
  imports: [CityEmblem],
  host: { '[style.--role]': 'tint()' },
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      container-type: size;
    }
    .card {
      position: relative;
      display: block;
      inline-size: 100%;
      block-size: 100%;
      overflow: hidden;
      border: max(2px, 2.5cqmin) solid #e8bd55;
      border-radius: 9cqmin;
      background:
        radial-gradient(
          85% 65% at 50% 40%,
          color-mix(in oklab, var(--role), white 42%),
          transparent 75%
        ),
        linear-gradient(var(--role), color-mix(in oklab, var(--role), black 45%));
      box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.35);
    }
    .card__art {
      position: absolute;
      inset: 4cqh 0 max(1.5rem, 17cqh);
      inline-size: 100%;
      block-size: calc(100% - 4cqh - max(1.5rem, 17cqh));
      filter: drop-shadow(0 0.125rem 0.25rem rgb(0 0 0 / 0.35));
    }
    /* Een lage, brede kaart: dan alleen hoofd en schouders. */
    @container (min-aspect-ratio: 11 / 10) {
      .card__art {
        inset-block: 2cqh auto;
        block-size: 100cqh;
      }
    }
    .card__number {
      position: absolute;
      inset: 2.5cqmin auto auto 2.5cqmin;
      display: inline-flex;
      align-items: center;
      gap: 0.1em;
      padding: 0.1em 0.35em;
      border-radius: 99px;
      background: rgb(0 0 0 / 0.55);
      color: #ffe08a;
      font-family: var(--dg-display);
      font-size: clamp(0.8125rem, 15cqmin, 1.625rem);
      line-height: 1.15;
    }
    .card__name {
      position: absolute;
      inset: auto 0 0;
      display: grid;
      place-content: center;
      block-size: max(1.5rem, 17cqh);
      background: linear-gradient(#fff6da, #efd493);
      color: #33210a;
      font-family: var(--dg-display);
      font-size: clamp(0.6875rem, min(13cqw, 13cqh), 1.5rem);
      line-height: 1;
      text-align: center;
      white-space: nowrap;
    }
    .back {
      display: grid;
      place-items: center;
      background:
        repeating-linear-gradient(45deg, rgb(255 255 255 / 0.07) 0 6px, transparent 6px 12px),
        repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.07) 0 6px, transparent 6px 12px),
        radial-gradient(circle, #3a62b8, #16254d);
      color: #ffd057;
      font-size: 44cqmin;
    }
  `,
  template: `
    @if (role(); as role) {
      <span class="card">
        <svg
          class="card__art"
          viewBox="0 0 100 130"
          preserveAspectRatio="xMidYMax meet"
          aria-hidden="true"
          focusable="false"
        >
          @for (part of portrait(); track $index) {
            <path [attr.fill]="part[0]" [attr.d]="part[1]" />
          }
        </svg>
        <span class="card__number"><dg-city-emblem [kind]="role" />{{ role }}</span>
        <span class="card__name">{{ name() }}</span>
      </span>
    } @else {
      <span class="card back"><dg-city-emblem kind="crown" /></span>
    }
  `,
})
export class CityRoleCard {
  private readonly i18n = inject(I18n);

  readonly role = input.required<number>();
  protected readonly tint = computed(() => ROLE_COLORS[this.role()]);
  protected readonly portrait = computed(() => PORTRAITS[this.role()] ?? []);
  protected readonly name = computed(() =>
    this.i18n.t(`game.stad-en-kroon.role.${this.role()}` as TranslationKey),
  );
}
