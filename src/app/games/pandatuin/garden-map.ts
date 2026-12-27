import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ICONS } from './garden-icon';
import { POND, Plot, SIDE, center, edgeLine, hexagon, isWet } from './garden';

/** Een plek of kanaal dat je kunt kiezen. */
export interface MapTarget {
  readonly id: string;
  readonly label: string;
}

const ZOOMS = [1, 1.5, 2.2] as const;

/**
 * De tuin van boven. Past altijd helemaal in het vak; wie inzoomt kan schuiven. Plekken die je kunt
 * kiezen zijn knoppen, ook met het toetsenbord.
 */
@Component({
  selector: 'dg-garden-map',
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
        [attr.aria-label]="label()"
      >
        <polygon class="pond" [attr.points]="pond" />
        <path class="ripple" d="M-24 -8q12 -9 24 0t24 0M-24 10q12 -9 24 0t24 0" />
        @for (plot of drawn(); track plot.at) {
          <g [attr.class]="'plot plot--' + plot.color" [class.plot--dry]="!plot.wet">
            <polygon [attr.points]="plot.points" />
            @switch (plot.color) {
              @case ('green') {
                <path
                  class="mark"
                  [attr.d]="'M' + plot.x + ' ' + (plot.y + 42) + 'q-9 -8 0 -16q9 8 0 16z'"
                />
              }
              @case ('yellow') {
                <circle class="mark" [attr.cx]="plot.x" [attr.cy]="plot.y + 34" r="6" />
              }
              @default {
                <path
                  class="mark"
                  [attr.d]="
                    'M' +
                    (plot.x - 8) +
                    ' ' +
                    (plot.y + 34) +
                    'h16M' +
                    plot.x +
                    ' ' +
                    (plot.y + 26) +
                    'v16'
                  "
                  stroke-width="5"
                />
              }
            }
            @for (stalk of plot.stalks; track $index) {
              <rect
                class="stalk"
                [attr.x]="plot.x - 20"
                [attr.y]="stalk"
                width="11"
                height="10"
                rx="2"
              />
            }
            <text [attr.x]="plot.x + 6" [attr.y]="plot.y + 4">{{ plot.bamboo }}</text>
            @if (plot.icon) {
              <g
                [attr.transform]="
                  'translate(' + (plot.x - 9) + ' ' + (plot.y - 44) + ') scale(0.75)'
                "
              >
                <path class="icon" [attr.d]="plot.icon" fill-rule="evenodd" />
              </g>
            }
          </g>
        }
        @for (channel of lines(); track channel.id) {
          <line
            class="bank"
            [attr.x1]="channel.x1"
            [attr.y1]="channel.y1"
            [attr.x2]="channel.x2"
            [attr.y2]="channel.y2"
          />
          <line
            class="channel"
            [attr.x1]="channel.x1"
            [attr.y1]="channel.y1"
            [attr.x2]="channel.x2"
            [attr.y2]="channel.y2"
          />
        }
        @if (spotlight(); as light) {
          <polygon class="spotlight" [attr.points]="light" />
        }
        @for (figure of figures(); track figure.name) {
          <g class="figure" [style.transform]="'translate(' + figure.x + 'px,' + figure.y + 'px)'">
            <circle [attr.class]="'figure__disc figure__disc--' + figure.name" r="16" />
            <path
              [attr.d]="figure.icon"
              transform="translate(-11 -11.500) scale(0.92)"
              fill-rule="evenodd"
            />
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
  protected readonly pond = hexagon(0, 0, SIDE - 1);
  protected readonly zoom = signal(0);
  protected readonly scale = computed(() => ZOOMS[this.zoom()] * 100);

  protected readonly drawn = computed(() =>
    this.plots().map((plot) => {
      const { x, y } = center(plot.at);
      return {
        ...plot,
        x,
        y,
        points: hexagon(x, y, SIDE - 1),
        wet: isWet(plot, this.channels()),
        icon: plot.improvement ? ICONS[plot.improvement] : null,
        stalks: Array.from({ length: plot.bamboo }, (_, i) => y + 8 - i * 12),
      };
    }),
  );
  protected readonly lines = computed(() => this.channels().map((id) => ({ id, ...edgeLine(id) })));
  protected readonly figures = computed(() =>
    (['gardener', 'panda'] as const).map((name) => {
      const { x, y } = center(name === 'panda' ? this.panda() : this.gardener());
      return { name, icon: ICONS[name], x: x + (name === 'panda' ? 24 : -24), y: y + 20 };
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
    const margin = SIDE + 6;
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
