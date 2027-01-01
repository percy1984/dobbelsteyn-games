import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  contentChild,
  inject,
  signal,
} from '@angular/core';
import { CardPreferences } from './card-preferences';
import { PlayingCard } from './playing-card';

/** Zo lang is een kaart onderweg. */
export const FLIGHT_MS = 1000;
/** Bij meer kaarten vertrekt de volgende steeds zoveel later. */
export const STAGGER_MS = 200;

/** Een plek op het scherm: het midden, en de maat van de kaart daar. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Flight {
  /** De kaart die open vliegt; null is met de achterkant boven. */
  readonly card: unknown;
  readonly from: Box | null;
  readonly to: Box | null;
}

export interface FlightOptions {
  readonly duration?: number;
  readonly stagger?: number;
  /** Zo lang blijven de kaarten na aankomst nog in beeld. */
  readonly hold?: number;
}

interface Flying {
  readonly id: number;
  readonly card: unknown;
  readonly width: number;
  readonly height: number;
  readonly from: Box;
  readonly to: Box;
}

/**
 * Laat kaarten zichtbaar van de ene plek naar de andere vliegen, over het spel heen. Zet hem in het
 * hoofdelement van de game en geef de plekken daarin een `data-spot`. Eigen kaarten (geen gewone
 * speelkaarten) krijgen hun voorkant uit een `<ng-template let-card>` als inhoud.
 *
 * Is `ready()` onwaar (minder beweging gewenst, tabblad niet in beeld, of geen ondersteuning), dan
 * vliegt er niets en toont de game de nieuwe stand meteen.
 */
@Component({
  selector: 'dg-card-flights',
  imports: [NgTemplateOutlet, PlayingCard],
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 20;
      overflow: hidden;
      pointer-events: none;
    }
    .flight {
      position: absolute;
      display: grid;
      border-radius: 0.3125rem;
      box-shadow: 0 0.75rem 1.5rem rgb(0 0 0 / 0.45);
      will-change: transform;
    }
    .flight__back {
      block-size: 100%;
      box-sizing: border-box;
      overflow: hidden;
      border: 1px solid #ffffff;
      border-radius: inherit;
      background: #8c1d18;
    }
  `,
  template: `
    @for (flight of flying(); track flight.id) {
      <div
        class="flight"
        [style.width.px]="flight.width"
        [style.height.px]="flight.height"
        [style.font-size.px]="flight.height * 0.26"
      >
        @if (flight.card === null) {
          <div class="flight__back"><dg-card /></div>
        } @else if (face(); as face) {
          <ng-container
            [ngTemplateOutlet]="face"
            [ngTemplateOutletContext]="{ $implicit: flight.card }"
          />
        } @else {
          <dg-card [card]="$any(flight.card)" />
        }
      </div>
    }
  `,
})
export class CardFlights {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly prefs = inject(CardPreferences);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly face = contentChild(TemplateRef);
  protected readonly flying = signal<readonly Flying[]>([]);
  private lastId = 0;
  private remembered = new Map<string, Box[]>();

  ready(): boolean {
    return (
      !this.destroyRef.destroyed &&
      typeof this.host.animate === 'function' &&
      this.prefs.moves() &&
      document.visibilityState !== 'hidden'
    );
  }

  /**
   * Een plek in de game. Ligt daar een waaier, dan is het het midden, met de maat van een kaart daarin.
   * Met `inner` telt het laatste element daarbinnen dat past, bijvoorbeeld de bovenste kaart.
   */
  box(spot: string, inner?: string): Box | null {
    const element = this.find(spot);
    const target = inner
      ? [...(element?.querySelectorAll<HTMLElement>(inner) ?? [])].at(-1)
      : element;
    return target ? boxOf(target) : null;
  }

  /** Alle kaarten op een plek, op volgorde. */
  boxes(spot: string, inner: string): Box[] {
    return [...(this.find(spot)?.querySelectorAll<HTMLElement>(inner) ?? [])]
      .map(boxOf)
      .filter((box) => box !== null);
  }

  /** Onthoudt waar je kaarten (`data-card`) nu liggen. Na je zet zijn ze al uit je hand verdwenen. */
  remember(): void {
    this.remembered = new Map();
    for (const element of this.host.parentElement?.querySelectorAll<HTMLElement>('[data-card]') ??
      []) {
      const box = boxOf(element);
      const card = element.dataset['card'] ?? '';
      if (box) {
        this.remembered.set(card, [...(this.remembered.get(card) ?? []), box]);
      }
    }
  }

  /** De onthouden plek van een eigen kaart, en anders het midden van je hand. */
  own(card: unknown): Box | null {
    return this.remembered.get(String(card))?.shift() ?? this.box('hand');
  }

  /** Klaar zodra het scherm de laatste wijzigingen toont, zodat een nieuwe plek te meten is. */
  rendered(): Promise<void> {
    return this.destroyRef.destroyed
      ? Promise.resolve()
      : new Promise((resolve) => afterNextRender(() => resolve(), { injector: this.injector }));
  }

  /** Klaar als alle kaarten er zijn. Geeft terug of er iets gevlogen heeft. */
  async fly(flights: readonly Flight[], options: FlightOptions = {}): Promise<boolean> {
    const { duration = FLIGHT_MS, stagger = STAGGER_MS, hold = 0 } = options;
    const flying = flights.flatMap(({ card, from, to }) =>
      from && to
        ? [
            {
              id: ++this.lastId,
              card,
              from,
              to,
              width: Math.max(from.width, to.width),
              height: Math.max(from.height, to.height),
            },
          ]
        : [],
    );
    if (!this.ready() || flying.length === 0) {
      return false;
    }
    this.flying.set(flying);
    await this.rendered();
    // Meestal de hoek van het scherm, tenzij een omhullend element iets anders bepaalt.
    const origin = this.host.getBoundingClientRect();
    this.host.querySelectorAll<HTMLElement>('.flight').forEach((element, index) => {
      element.animate(flightFrames(flying[index], origin), {
        duration,
        delay: index * stagger,
        easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
        fill: 'both',
      });
    });
    // Een timer en niet `finished`: die blijft hangen als het tabblad uit beeld raakt.
    const total = duration + (flying.length - 1) * stagger + hold;
    await new Promise((resolve) => setTimeout(resolve, total));
    this.flying.set([]);
    return true;
  }

  private find(spot: string): HTMLElement | null {
    return this.host.parentElement?.querySelector<HTMLElement>(`[data-spot="${spot}"]`) ?? null;
  }
}

/** Van de ene plek naar de andere, onderweg iets opgetild. */
export function flightFrames(
  { from, to, width, height }: Pick<Flying, 'from' | 'to' | 'width' | 'height'>,
  origin: { readonly left: number; readonly top: number },
): Keyframe[] {
  const at = (x: number, y: number, scale: number): string =>
    `translate(${x - origin.left - width / 2}px, ${y - origin.top - height / 2}px) scale(${scale})`;
  // Een worp: onderweg iets omhoog, dichterbij en een beetje gedraaid in de richting van de vlucht.
  const lift = Math.min(28, Math.hypot(to.x - from.x, to.y - from.y) * 0.12);
  const turn = Math.sign(to.x - from.x) * 7;
  const [start, end] = [from.width / width, to.width / width];
  return [
    { transform: at(from.x, from.y, start) },
    {
      transform: `${at((from.x + to.x) / 2, (from.y + to.y) / 2 - lift, ((start + end) / 2) * 1.2)} rotate(${turn}deg)`,
    },
    { transform: at(to.x, to.y, end) },
  ];
}

function boxOf(element: HTMLElement): Box | null {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }
  // De maat zonder draaiing, van een kaart in de waaier als die er is.
  const card = element.querySelector<HTMLElement>('.back, .fan-card') ?? element;
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: card.offsetWidth || rect.width,
    height: card.offsetHeight || rect.height,
  };
}
