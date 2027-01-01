import { Component, computed, inject, input } from '@angular/core';
import { SEASONS, SeasonName } from '../../core/season/calendar';
import { Season } from '../../core/season/season';
import { SeasonShapes, SeasonWardrobe } from '../season/season-art';
import type { HatPlace } from '../season/season-looks';

/** Achtergrond en vorm van de poppetjes: fel genoeg om elkaar op tafel uit elkaar te houden. */
const COLORS: readonly (readonly [string, string])[] = [
  ['#ff8a5c', '#7a2208'],
  ['#4fc3a1', '#06453a'],
  ['#ffcb47', '#6b4300'],
  ['#8f9bff', '#20265f'],
  ['#ff8fb1', '#6e1436'],
  ['#6cc5f5', '#0b3f5e'],
  ['#b8d95a', '#39500a'],
  ['#d79bf2', '#4b1a66'],
  ['#f2a65a', '#5c2f05'],
  ['#7be0d6', '#08474a'],
];

/** Waar de versiering van het thema op het hoofd zit: [voor een mens, voor een bot]. */
const PLACES: Readonly<Record<HatPlace, readonly [string, string]>> = {
  top: ['translate(15 -9) scale(1.06)', 'translate(15 -8) scale(1.06)'],
  side: ['translate(39 -3) rotate(14) scale(0.72)', 'translate(41 -2) rotate(14) scale(0.72)'],
  lip: ['translate(21 23.5) scale(0.7)', 'translate(21 38) scale(0.7)'],
};

/**
 * Het gezicht van een speler, getekend uit de naam: dezelfde naam geeft altijd hetzelfde poppetje. Een
 * bot is een robot. Bij een feestdag draagt iedereen iets van het thema, in een gewoon jaargetijde een
 * deel van de poppetjes. Alleen beeld; de naam staat er als tekst bij.
 */
@Component({
  selector: 'dg-avatar',
  imports: [SeasonShapes],
  host: { 'aria-hidden': 'true', '[style.--avatar]': 'color()[0]' },
  styles: `
    :host {
      display: inline-block;
      flex: none;
      inline-size: var(--avatar-size, 2.5rem);
      aspect-ratio: 1;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      overflow: visible;
    }
    .eyes {
      transform-box: fill-box;
      transform-origin: center;
    }
    @media (prefers-reduced-motion: no-preference) {
      .eyes {
        animation: blink 5s var(--blink, 0s) infinite;
      }
    }
    @keyframes blink {
      0%,
      95%,
      100% {
        transform: none;
      }
      97.5% {
        transform: scaleY(0.1);
      }
    }
  `,
  template: `
    <svg viewBox="0 0 64 64" focusable="false" [style.--blink]="blink()">
      @if (bot()) {
        @if (!festive()) {
          <path d="M32 12V5" [attr.stroke]="color()[0]" stroke-width="4" stroke-linecap="round" />
          <circle cx="32" cy="5" r="4.5" [attr.fill]="color()[0]" />
        }
        <rect x="1" y="27" width="62" height="16" rx="6" [attr.fill]="color()[1]" />
        <rect x="6" y="11" width="52" height="48" rx="14" [attr.fill]="color()[0]" />
        <rect x="6" y="11" width="52" height="24" rx="14" fill="#fff" opacity="0.18" />
        <rect x="13" y="22" width="38" height="20" rx="9" fill="#16202e" />
        <g class="eyes" fill="#9ff3ff">
          @if (face() === 0) {
            <rect x="20" y="27" width="7" height="10" rx="3" />
            <rect x="37" y="27" width="7" height="10" rx="3" />
          } @else if (face() === 1) {
            <circle cx="24" cy="32" r="5" />
            <circle cx="40" cy="32" r="5" />
          } @else {
            <path
              d="M19 35q4.5-8 9 0M36 35q4.5-8 9 0"
              fill="none"
              stroke="#9ff3ff"
              stroke-width="4"
              stroke-linecap="round"
            />
          }
        </g>
        <path
          d="M25 50h14"
          [attr.stroke]="color()[1]"
          stroke-width="4"
          stroke-linecap="round"
          stroke-dasharray="1 6"
        />
      } @else {
        <!-- Een pion: hoofd op schouders. -->
        <rect x="2" y="2" width="60" height="60" rx="18" [attr.fill]="color()[1]" />
        <path d="M8 62c1-15 11-21 24-21s23 6 24 21z" [attr.fill]="color()[0]" opacity="0.75" />
        <circle cx="32" cy="29" r="20" [attr.fill]="color()[0]" />
        <path d="M14 24a19 19 0 0 1 36 0c-9-7-27-7-36 0z" fill="#fff" opacity="0.2" />
        <g class="eyes" [attr.fill]="color()[1]">
          <circle cx="25" cy="28" r="3.5" />
          <circle cx="39" cy="28" r="3.5" />
        </g>
        @switch (face()) {
          @case (0) {
            <path
              d="M24 36q8 8 16 0"
              fill="none"
              [attr.stroke]="color()[1]"
              stroke-width="3.5"
              stroke-linecap="round"
            />
          }
          @case (1) {
            <path d="M24 35h16q-1 9-8 9t-8-9z" [attr.fill]="color()[1]" />
          }
          @default {
            <path
              d="M27 38q6 4 11-2"
              fill="none"
              [attr.stroke]="color()[1]"
              stroke-width="3.5"
              stroke-linecap="round"
            />
          }
        }
        @switch (hat()) {
          @case (0) {
            <path
              d="M18 13l3-11 7 6 4-8 4 8 7-6 3 11z"
              fill="#ffd34d"
              stroke="#7a4b00"
              stroke-width="1.5"
            />
          }
          @case (1) {
            <path d="M12 20a20 17 0 0 1 40 0z" [attr.fill]="color()[1]" />
            <path
              d="M34 20h26"
              [attr.stroke]="color()[1]"
              stroke-width="5"
              stroke-linecap="round"
            />
          }
          @case (2) {
            <path
              d="M32 10q-6-9 2-9M32 10q4-8 10-5"
              fill="none"
              [attr.stroke]="color()[0]"
              stroke-width="4"
              stroke-linecap="round"
            />
          }
          @case (3) {
            <g fill="none" stroke="#fff" stroke-width="2.5">
              <circle cx="25" cy="28" r="7" />
              <circle cx="39" cy="28" r="7" />
            </g>
          }
        }
      }
      @if (festive(); as festive) {
        <g [dgSeasonArt]="festive.hat" [attr.transform]="festive.at" />
      }
    </svg>
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly bot = input(false);
  /** Plaats aan tafel: zo hebben spelers in hetzelfde spel nooit dezelfde kleur. */
  readonly seat = input<number | null>(null);

  private readonly season = inject(Season);
  private readonly wardrobe = inject(SeasonWardrobe);

  private readonly hash = computed(() => {
    let hash = 7;
    for (const char of this.name()) {
      hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    }
    return hash;
  });
  protected readonly color = computed(() => COLORS[(this.seat() ?? this.hash()) % COLORS.length]);
  protected readonly face = computed(() => (this.hash() >>> 3) % 3);
  /** Wat dit poppetje van het thema draagt. */
  protected readonly festive = computed(() => {
    const look = this.wardrobe.look();
    const everyday = SEASONS.includes(this.season.look() as SeasonName);
    return look && (!everyday || this.hash() % 2 === 0)
      ? { hat: look.hat, at: PLACES[look.place][this.bot() ? 1 : 0], place: look.place }
      : null;
  });
  /** De eigen hoofddeksels (0, 1 en 2) gaan af als er iets van het thema op het hoofd staat. */
  protected readonly hat = computed(() => {
    const hat = (this.hash() >>> 5) % 5;
    return this.festive()?.place === 'top' && hat < 3 ? null : hat;
  });
  protected readonly blink = computed(() => `${-(this.hash() % 50) / 10}s`);
}
