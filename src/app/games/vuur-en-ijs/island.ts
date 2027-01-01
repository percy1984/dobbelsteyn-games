import { Component, computed, input } from '@angular/core';

export type Side = 'fire' | 'ice';

/** Eén plek op het bord: eiland en plek op het eiland (allebei 0 tot en met 6). */
export type Place = readonly [island: number, hole: number];

/** Midden van elke plek in de tekening (viewBox 290 x 144). De zeven lijnen zijn hierin echt recht. */
export const HOLES = [
  { x: 145, y: 22 },
  { x: 104, y: 55 },
  { x: 186, y: 55 },
  { x: 22, y: 122 },
  { x: 145, y: 72 },
  { x: 268, y: 122 },
  { x: 145, y: 122 },
] as const;

export const ISLAND_SIZE = { width: 290, height: 144 } as const;

/** In het overzicht zijn de pionnen iets groter dan hun plek, anders zie je ze op een telefoon niet. */
export const OVERVIEW_PEG = 1.4;

/** Vuur is een vlam en ijs een kristal: het verschil zit in de vorm én de kleur. */
@Component({
  // Een groep binnen een SVG: een eigen element kan daar niet.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'svg:g[dgPeg]',
  styleUrl: './peg.scss',
  template: `
    @if (side() === 'fire') {
      <svg:circle class="glow" r="23" fill="url(#vi-ember)" />
      <svg:path
        class="flame outline"
        fill="url(#vi-fire)"
        d="M1-18C3-10 14-5 14 5A14 13 0 0 1-14 5C-14-1-10-3-9-10C-5-8-3-4-3-1C1-5 2-12 1-18Z"
      />
      <svg:path
        class="flame flame--inner"
        fill="#ffe97a"
        d="M1-4C2 1 7 3 7 9A7 6.500 0 0 1-7 9C-7 5-3 4-3 1C0 2 1 0 1-4Z"
      />
    } @else {
      <svg:circle class="glow" r="23" fill="url(#vi-frost)" />
      <svg:path class="outline" fill="#1f86d6" d="M0-19L14-9V8L0 18L-14 8V-9Z" />
      <svg:path fill="#dff6ff" d="M0-19L-14-9L-5-5L0-19Z" />
      <svg:path fill="#a9dcff" d="M0-19L14-9L5-5L-5-5Z" />
      <svg:path fill="#7cc4f8" d="M-14-9L-5-5V7L-14 8Z" />
      <svg:path fill="#4fa9ec" d="M-5-5H5V7H-5Z" />
      <svg:path fill="#2b8edb" d="M14-9L5-5V7L14 8Z" />
      <svg:path fill="#1668b0" d="M-14 8L-5 7H5L14 8L0 18Z" />
      <svg:path class="glint" fill="#fff" d="M-5-15L-3-9L3-7L-3-5L-5 1L-7-5L-13-7L-7-9Z" />
    }
  `,
})
export class Peg {
  readonly side = input.required<Side>({ alias: 'dgPeg' });
}

/** De omtrek van het land, van hoek naar hoek door de buitenste plekken. */
const COAST =
  'M145 20Q112 38 92 58Q48 84 24 120Q84 128 145 124Q206 128 266 120Q242 84 198 58Q178 38 145 20Z';

/**
 * De tekening van één eiland met zijn zeven plekken, voor het overzicht en voor de vergroting. Alleen
 * beeld: de knoppen en de teksten voor schermlezers liggen eroverheen (zie `VuurEnIjs`).
 */
@Component({
  selector: 'dg-vuur-en-ijs-island',
  imports: [Peg],
  styleUrl: './island.scss',
  host: { 'aria-hidden': 'true', '[class.alive]': 'alive()' },
  template: `
    <svg [attr.viewBox]="viewBox" [attr.data-owner]="owner()" [class.highlight]="highlight()">
      <!-- Elk eiland heeft dezelfde verlopen bij zich; dubbele namen zijn hier dus altijd gelijk. -->
      <defs>
        <linearGradient id="vi-sand" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stop-color="#ffedb8" />
          <stop offset="1" stop-color="#d8a95c" />
        </linearGradient>
        <linearGradient id="vi-lava" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stop-color="#6a3a34" />
          <stop offset="1" stop-color="#37161a" />
        </linearGradient>
        <linearGradient id="vi-snow" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" stop-color="#8fcdf3" />
        </linearGradient>
        <linearGradient id="vi-fire" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff3d14" />
          <stop offset="0.55" stop-color="#ff7a1a" />
          <stop offset="1" stop-color="#ffc02e" />
        </linearGradient>
        <radialGradient id="vi-ember">
          <stop offset="0.3" stop-color="#ffb13d" />
          <stop offset="1" stop-color="#ff5a1f" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="vi-frost">
          <stop offset="0.3" stop-color="#9be3ff" />
          <stop offset="1" stop-color="#4fb4ff" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="vi-pit" cy="0.7">
          <stop offset="0.35" stop-color="#4a3a2a" />
          <stop offset="1" stop-color="#1b120c" />
        </radialGradient>
      </defs>
      <path class="foam" [attr.d]="coast" transform="translate(0 10)" />
      @if (highlight()) {
        <path
          class="halo"
          [class.halo--win]="alive()"
          [attr.d]="coast"
          transform="translate(0 4)"
        />
      }
      <path class="cliff" [attr.d]="coast" transform="translate(0 12)" />
      <path class="land" [attr.d]="coast" [attr.fill]="ground()" [attr.stroke]="ground()" />
      <path class="glade" [attr.d]="coast" />
      <path class="lines lines--glow" [attr.d]="paths" />
      <path class="lines" [attr.d]="paths" />
      @if (owner(); as owner) {
        <g transform="translate(44 34) scale(2.200)">
          <g class="emblem" [dgPeg]="owner"></g>
        </g>
      }
      @for (hole of holes(); track $index) {
        <g [attr.transform]="hole.transform">
          <circle class="hole" [class.hole--target]="hole.target" r="20" fill="url(#vi-pit)" />
          @if (hole.source || hole.picked) {
            <circle class="ring" [class.ring--picked]="hole.picked" r="21" />
          } @else if (hole.last) {
            <circle class="ring ring--last" r="21" />
          }
          @if (hole.side; as side) {
            <g [attr.transform]="alive() ? null : 'scale(' + overviewPeg + ')'">
              <g
                [dgPeg]="side"
                class="peg"
                [attr.data-hole]="$index"
                [class.ghost]="hole.picked"
                [class.lifted]="hole.source"
              ></g>
            </g>
          }
        </g>
      }
    </svg>
  `,
})
export class IslandDrawing {
  readonly cells = input.required<readonly (Side | null)[]>();
  readonly owner = input<Side | null>(null);
  /** Een rand van licht: het vergrote eiland, of een eiland van de winnende lijn. */
  readonly highlight = input(false);
  /** Vlammen die echt branden: in de vergroting, want overal tegelijk is zwaar voor een telefoon. */
  readonly alive = input(false);
  /** Plekken waar de gekozen pion heen mag. */
  readonly targets = input<readonly number[]>([]);
  readonly source = input<number | null>(null);
  /** De gekozen bestemming, met de kleur van wie zet. */
  readonly picked = input<number | null>(null);
  readonly pickedSide = input<Side | null>(null);
  /** Waar de laatste zet eindigde. */
  readonly last = input<number | null>(null);

  protected readonly viewBox = `0 0 ${ISLAND_SIZE.width} ${ISLAND_SIZE.height}`;
  protected readonly overviewPeg = OVERVIEW_PEG;
  protected readonly coast = COAST;
  protected readonly paths =
    'M145 22L22 122H268ZM145 22V122M22 122L186 55M268 122L104 55M104 55H186L145 122Z';
  protected readonly ground = computed(() => {
    const owner = this.owner();
    return `url(#vi-${owner === 'fire' ? 'lava' : owner === 'ice' ? 'snow' : 'sand'})`;
  });

  protected readonly holes = computed(() =>
    HOLES.map(({ x, y }, index) => ({
      transform: `translate(${x} ${y})`,
      side: this.picked() === index ? this.pickedSide() : (this.cells()[index] ?? null),
      target: this.targets().includes(index),
      source: this.source() === index,
      picked: this.picked() === index,
      last: this.last() === index,
    })),
  );
}
