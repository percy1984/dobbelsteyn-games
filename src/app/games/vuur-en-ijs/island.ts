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

/** Vuur is een vlam en ijs een kristal: het verschil zit in de vorm én de kleur. */
export const SIDE_SHAPE: Readonly<Record<Side, string>> = {
  fire: 'M1-17C3-9 13-5 13 5A13 12 0 0 1-13 5C-13-1-9-3-8-9C-4-7-3-4-3-1C1-5 2-11 1-17Z',
  ice: 'M0-17L13-8V8L0 17L-13 8V-8Z',
};

/**
 * De tekening van één eiland met zijn zeven plekken, voor het overzicht en voor de vergroting. Alleen
 * beeld: de knoppen en de teksten voor schermlezers liggen eroverheen (zie `VuurEnIjs`).
 */
@Component({
  selector: 'dg-vuur-en-ijs-island',
  styleUrl: './island.scss',
  host: { 'aria-hidden': 'true' },
  template: `
    <svg [attr.viewBox]="viewBox" [attr.data-owner]="owner()" [class.highlight]="highlight()">
      <path class="edge" d="M145 22L22 122H268Z" />
      <path class="land" d="M145 22L22 122H268Z" />
      <path class="lines" d="M145 22L22 122H268ZM145 22V122M22 122L186 55M268 122L104 55" />
      <path class="lines" d="M104 55H186L145 122Z" />
      @if (owner(); as owner) {
        <path
          [attr.data-side]="owner"
          [attr.d]="shapes[owner]"
          transform="translate(42 38) scale(2)"
        />
      }
      @for (hole of holes(); track $index) {
        <g [attr.transform]="hole.transform">
          <circle class="hole" [class.hole--target]="hole.target" r="19" />
          @if (hole.source || hole.picked) {
            <circle class="ring" [class.ring--picked]="hole.picked" r="20" />
          } @else if (hole.last) {
            <circle class="ring ring--last" r="20" />
          }
          @if (hole.side; as side) {
            <path
              [attr.data-side]="side"
              [class.ghost]="hole.picked"
              [attr.d]="shapes[side]"
              transform="scale(0.88)"
            />
          }
        </g>
      }
    </svg>
  `,
})
export class IslandDrawing {
  readonly cells = input.required<readonly (Side | null)[]>();
  readonly owner = input<Side | null>(null);
  /** Extra dikke rand: het vergrote eiland, of een eiland van de winnende lijn. */
  readonly highlight = input(false);
  /** Plekken waar de gekozen pion heen mag. */
  readonly targets = input<readonly number[]>([]);
  readonly source = input<number | null>(null);
  /** De gekozen bestemming, met de kleur van wie zet. */
  readonly picked = input<number | null>(null);
  readonly pickedSide = input<Side | null>(null);
  /** Waar de laatste zet eindigde. */
  readonly last = input<number | null>(null);

  protected readonly viewBox = `0 0 ${ISLAND_SIZE.width} ${ISLAND_SIZE.height}`;
  protected readonly shapes = SIDE_SHAPE;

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
