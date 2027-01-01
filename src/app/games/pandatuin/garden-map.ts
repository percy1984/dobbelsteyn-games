import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { GardenParts } from './garden-art';
import { POND, Plot, SIDE, center, edgeLine, hexagon, isWet, spotOf } from './garden';

/** Een plek of kanaal dat je kunt kiezen. */
export interface MapTarget {
  readonly id: string;
  readonly label: string;
}

/** Kleuren van de bovenkant van een perceel: licht in het midden, dieper naar de rand. */
const SHADES = [
  { color: 'green', light: '#c9ef9d', dark: '#8bc96a' },
  { color: 'yellow', light: '#fff0a6', dark: '#eecb52' },
  { color: 'pink', light: '#ffdbe6', dark: '#f09ab5' },
] as const;

/** Hoe vaak een figuur verhuisde: even en oneven wisselen de sprong af, zodat die opnieuw begint. */
interface Hop {
  readonly at: string;
  readonly count: number;
}
const hop = (at: string, previous?: { readonly value: Hop }): Hop => ({
  at,
  count:
    previous && previous.value.at !== at ? previous.value.count + 1 : (previous?.value.count ?? 0),
});

const ZOOMS = [1, 1.5, 2.2] as const;

/**
 * De tuin van boven. Past altijd helemaal in het vak; wie inzoomt kan schuiven. Plekken die je kunt
 * kiezen zijn knoppen, ook met het toetsenbord.
 */
@Component({
  selector: 'dg-garden-map',
  imports: [GardenParts],
  styleUrl: './garden-map.scss',
  template: `
    <div
      #view
      class="view"
      [class.view--zoomed]="zoom() > 0"
      [attr.tabindex]="zoom() > 0 ? 0 : null"
    >
      <svg
        [attr.viewBox]="viewBox()"
        [style.width.%]="scale()"
        [style.height.%]="scale()"
        role="group"
        [class.garden--aim]="aiming()"
        [attr.aria-label]="label()"
      >
        <defs>
          <pattern id="garden-grass" width="120" height="104" patternUnits="userSpaceOnUse">
            <rect width="120" height="104" fill="#3c7f35" />
            <path
              fill="#478f3d"
              d="M0 0h60v52H0zM60 52h60v52H60zM20 70q4-10 8 0zM84 22q4-10 8 0z"
            />
            <path
              fill="none"
              stroke="#2f6b2b"
              stroke-linecap="round"
              stroke-width="2.5"
              d="M14 34l-3-7m3 7v-9m0 9l3-7M96 88l-3-7m3 7v-9m0 9l3-7M70 18l-2-5m2 5l2-6M40 92l-2-5m2 5l2-6"
            />
            <circle cx="38" cy="18" r="2.4" fill="#ffe9a8" />
            <circle cx="106" cy="66" r="2.4" fill="#ffc3d2" />
          </pattern>
          <radialGradient id="garden-pond" cx="0.45" cy="0.35" r="0.75">
            <stop offset="0" stop-color="#8fe0ff" />
            <stop offset="0.6" stop-color="#3aa0e0" />
            <stop offset="1" stop-color="#1f6cb4" />
          </radialGradient>
          @for (shade of shades; track shade.color) {
            <radialGradient [id]="'garden-' + shade.color" cx="0.4" cy="0.25" r="0.9">
              <stop offset="0" [attr.stop-color]="shade.light" />
              <stop offset="1" [attr.stop-color]="shade.dark" />
            </radialGradient>
          }
        </defs>
        <rect x="-3000" y="-3000" width="6000" height="6000" fill="url(#garden-grass)" />

        <!-- De grond: eerst alle zijkanten, dan de bovenkanten. Zo ligt elk perceel als blok op het gras. -->
        @for (plot of drawn(); track plot.at) {
          <polygon class="shadow" [attr.points]="plot.points" />
        }
        <polygon class="pond__rim" [attr.points]="pond" />
        <polygon class="pond" [attr.points]="pondInner" />
        <g class="koi">
          <path fill="#ff8a3c" d="M-20 -3q9 -8 18 0l7 -5q-2 5 0 10l-7 -5q-9 8 -18 0z" />
          <path fill="#fff" d="M-14 -6q5 -2 8 1q-4 4 -9 3z" />
        </g>
        <path class="ripple" d="M-28 14q9 -6 18 0t18 0M0 -24q7 -5 14 0t14 0" />
        <path
          fill="#3f9a4a"
          stroke="#2b7436"
          stroke-width="1.5"
          d="M22 12l11 -5a12 9 0 1 1 -11 -4zM-26 -18l8 -5a9 7 0 1 1 -8 -3z"
        />
        <path fill="#ffb7cf" d="M20 17q-4 -7 2 -9q0 -5 4 -5q4 0 4 5q6 2 2 9q-6 3 -12 0z" />

        @for (plot of drawn(); track plot.at) {
          <g
            [attr.class]="'plot plot--' + plot.color"
            [class.plot--dry]="!plot.wet"
            [class.plot--target]="plot.target"
          >
            <polygon class="soil" [attr.points]="plot.points" />
            <polygon
              class="ground"
              [attr.points]="plot.points"
              [attr.fill]="'url(#garden-' + plot.color + ')'"
            />
            <polygon class="edge" [attr.points]="plot.inner" />
            <g [attr.transform]="'translate(' + plot.x + ' ' + plot.y + ')'">
              @if (plot.wet) {
                <path class="tufts" d="M-30 -14l-3 -8m3 8v-10m0 10l3 -8M26 -24l-2 -6m2 6l2 -7" />
              } @else {
                <path
                  class="cracks"
                  d="M-32 -12l12 5l4 12m-4 -12l14 -8M14 -28l6 10l14 2m-14 -2l-4 9"
                />
              }
              @switch (plot.color) {
                @case ('green') {
                  <path class="mark" d="M26 38q-10 -8 0 -17q10 9 0 17z" />
                }
                @case ('yellow') {
                  <circle class="mark" cx="26" cy="30" r="6.5" />
                }
                @default {
                  <path class="mark" d="M18 30h16M26 22v16" stroke-width="5.5" />
                }
              }
            </g>
          </g>
        }
        @for (channel of lines(); track channel.id) {
          <g class="canal">
            <line
              class="canal__bank"
              [attr.x1]="channel.x1"
              [attr.y1]="channel.y1"
              [attr.x2]="channel.x2"
              [attr.y2]="channel.y2"
            />
            <line
              class="canal__water"
              [attr.x1]="channel.x1"
              [attr.y1]="channel.y1"
              [attr.x2]="channel.x2"
              [attr.y2]="channel.y2"
            />
            <line
              class="canal__flow"
              [attr.x1]="channel.x1"
              [attr.y1]="channel.y1"
              [attr.x2]="channel.x2"
              [attr.y2]="channel.y2"
            />
          </g>
        }

        @if (spotlight(); as light) {
          <polygon class="spotlight" [attr.points]="light" />
        }

        <!-- Bamboe en verbeteringen staan rechtop, dus boven de kanalen en de percelen erachter. -->
        @for (plot of drawn(); track plot.at) {
          <g
            [attr.class]="'growth plot--' + plot.color"
            [class.plot--dry]="!plot.wet"
            [class.plot--target]="plot.target"
            [attr.transform]="'translate(' + plot.x + ' ' + plot.y + ')'"
          >
            @if (plot.improvement; as improvement) {
              <g transform="translate(6 -40)">
                <circle class="sign" cx="15" cy="15" r="16" />
                <g transform="translate(3 3) scale(0.5)" [dgGardenArt]="improvement"></g>
              </g>
            }
            <ellipse class="base" cx="-19" cy="27" rx="15" ry="6" />
            @for (stalk of plot.stalks; track $index) {
              <g class="stalk">
                <rect x="-26" [attr.y]="stalk" width="14" height="14" rx="3.5" />
                <rect
                  class="shine"
                  x="-23.5"
                  [attr.y]="stalk + 2.5"
                  width="3.5"
                  height="9"
                  rx="1.7"
                />
              </g>
            }
            @if (plot.stalks.length) {
              <path
                class="leaves"
                [attr.transform]="'translate(-19 ' + plot.top + ')'"
                d="M0 2q-5 -15 -19 -12q4 12 19 12zM0 2q3 -16 18 -15q-2 14 -18 15zM0 2q-3 -13 3 -19q8 9 -3 19z"
              />
            }
            <g class="count" [class.count--none]="plot.bamboo === 0">
              <circle cx="2" cy="27" r="12.5" />
              <text x="2" y="34">{{ plot.bamboo }}</text>
            </g>
          </g>
        }
        @for (figure of figures(); track figure.name) {
          <g class="figure" [style.transform]="'translate(' + figure.x + 'px,' + figure.y + 'px)'">
            <ellipse class="figure__shadow" cx="0" cy="17" rx="17" ry="6" />
            <g [attr.class]="'figure__body figure__body--' + figure.hop">
              @if (figure.name === 'panda') {
                <path fill="#22222a" d="M-15 20q-3 -21 15 -21t15 21z" />
                <path fill="#fff" d="M-8 19q-2 -14 8 -14t8 14z" />
              } @else {
                <path fill="#2f63a0" d="M-14 20q-2 -20 14 -20t14 20z" />
                <path fill="#ffd873" d="M12 21v-27h2.500v27zM8 -12h10l-2 7h-6z" />
              }
              <g transform="translate(-20 -37) scale(0.83)" [dgGardenArt]="figure.name"></g>
            </g>
          </g>
        }
        @for (target of buttons(); track target.id) {
          <g
            class="target"
            [class.target--selected]="selected() === target.id"
            role="button"
            tabindex="0"
            [attr.aria-label]="target.label"
            [attr.aria-pressed]="selected() === target.id"
            (click)="pick.emit(target.id)"
            (keydown.enter)="press($event, target.id)"
            (keydown.space)="press($event, target.id)"
          >
            @if (target.points) {
              <polygon [attr.points]="target.points" />
            } @else {
              <line
                [attr.x1]="target.x1"
                [attr.y1]="target.y1"
                [attr.x2]="target.x2"
                [attr.y2]="target.y2"
              />
              <circle [attr.cx]="target.x" [attr.cy]="target.y" r="17" />
            }
          </g>
        }
      </svg>
    </div>
    <div #zoomButtons class="zoom">
      <button
        type="button"
        [attr.aria-label]="zoomIn()"
        [disabled]="zoom() === 2"
        (click)="setZoom(zoom() + 1)"
      >
        <span aria-hidden="true">+</span>
      </button>
      @if (zoom() > 0) {
        <button type="button" [attr.aria-label]="zoomOut()" (click)="setZoom(zoom() - 1)">
          <span aria-hidden="true">-</span>
        </button>
      }
    </div>
  `,
})
export class GardenMap {
  readonly label = input.required<string>();
  readonly zoomIn = input.required<string>();
  readonly zoomOut = input.required<string>();
  readonly plots = input.required<readonly Plot[]>();
  readonly channels = input.required<readonly string[]>();
  readonly gardener = input.required<string>();
  readonly panda = input.required<string>();
  readonly targets = input<readonly MapTarget[]>([]);
  readonly selected = input<string | null>(null);
  /** Een plek die even oplicht, omdat er net iets gebeurde. */
  readonly highlight = input<string | null>(null);
  readonly pick = output<string>();

  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
  private readonly zoomButtons = viewChild.required<ElementRef<HTMLElement>>('zoomButtons');
  private readonly injector = inject(Injector);
  protected readonly shades = SHADES;
  protected readonly pond = hexagon(0, 0, SIDE - 1);
  protected readonly pondInner = hexagon(0, 0, SIDE - 7);
  protected readonly zoom = signal(0);
  protected readonly scale = computed(() => ZOOMS[this.zoom()] * 100);

  protected readonly drawn = computed(() =>
    // Van achter naar voren, zodat hoog bamboe over het perceel erachter valt.
    [...this.plots()]
      .sort((a, b) => spotOf(a.at)[1] - spotOf(b.at)[1])
      .map((plot) => {
        const { x, y } = center(plot.at);
        return {
          ...plot,
          x,
          y,
          points: hexagon(x, y, SIDE - 1),
          inner: hexagon(x, y, SIDE - 4),
          wet: isWet(plot, this.channels()),
          target: this.targets().some((target) => target.id === plot.at),
          stalks: Array.from({ length: plot.bamboo }, (_, i) => 14 - i * 14),
          top: 28 - plot.bamboo * 14,
        };
      }),
  );
  protected readonly lines = computed(() => this.channels().map((id) => ({ id, ...edgeLine(id) })));
  /** Je kiest een perceel (en geen rand of lege plek): dan dimt de rest. */
  protected readonly aiming = computed(() => this.drawn().some((plot) => plot.target));
  private readonly hops = {
    gardener: linkedSignal<string, Hop>({ source: this.gardener, computation: hop }),
    panda: linkedSignal<string, Hop>({ source: this.panda, computation: hop }),
  };
  protected readonly figures = computed(() =>
    (['gardener', 'panda'] as const).map((name) => {
      const { at, count } = this.hops[name]();
      const { x, y } = center(at);
      return {
        name,
        hop: count === 0 ? 'still' : count % 2 ? 'odd' : 'even',
        x: x + (name === 'panda' ? 24 : 4),
        y: y + (name === 'panda' ? 8 : -12),
      };
    }),
  );
  protected readonly spotlight = computed(() => {
    const at = this.highlight();
    if (!at || at.includes('|')) {
      return null;
    }
    const { x, y } = center(at);
    return hexagon(x, y, SIDE - 3);
  });
  protected readonly buttons = computed(() =>
    this.targets().map((target) => {
      if (target.id.includes('|')) {
        return { ...target, ...edgeLine(target.id), points: null };
      }
      const { x, y } = center(target.id);
      return { ...target, x, y, x1: 0, y1: 0, x2: 0, y2: 0, points: hexagon(x, y, SIDE - 4) };
    }),
  );

  /** Net groot genoeg voor alles wat er ligt en wat je kunt kiezen, met een rand. */
  protected readonly viewBox = computed(() => {
    const spots = [
      POND,
      ...this.plots().map((plot) => plot.at),
      ...this.targets().flatMap((target) => target.id.split('|')),
    ].map(center);
    const xs = spots.map((spot) => spot.x);
    const ys = spots.map((spot) => spot.y);
    const margin = SIDE + 10;
    const [left, top] = [Math.min(...xs) - margin, Math.min(...ys) - margin];
    // Een kleine tuin wordt niet reusachtig.
    const width = Math.max(Math.max(...xs) + margin - left, 330);
    const height = Math.max(Math.max(...ys) + margin - top, 260);
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
    return [midX - width / 2, midY - height / 2, width, height]
      .map((value) => Math.round(value))
      .join(' ');
  });

  /** Zoomt om het midden van wat je nu ziet. */
  protected setZoom(zoom: number): void {
    const view = this.view().nativeElement;
    const x = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth;
    const y = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight;
    const buttons = this.zoomButtons().nativeElement;
    const focused = buttons.contains(document.activeElement);
    this.zoom.set(zoom);
    afterNextRender(
      () => {
        view.scrollLeft = x * view.scrollWidth - view.clientWidth / 2;
        view.scrollTop = y * view.scrollHeight - view.clientHeight / 2;
        // De knop kan verdwijnen of uitgaan: dan gaat de focus naar de andere.
        if (focused && !buttons.querySelector('button:enabled:focus')) {
          buttons.querySelector<HTMLElement>('button:enabled')?.focus();
        }
      },
      { injector: this.injector },
    );
  }

  protected press(event: Event, id: string): void {
    event.preventDefault();
    this.pick.emit(id);
  }
}
