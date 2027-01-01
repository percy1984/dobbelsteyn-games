import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

/** De hoek tussen twee kaarten, en van de hele waaier, in graden. */
const MAX_TURN = 4;
const MAX_SPREAD = 22;
/** Een gedraaide kaart is iets breder dan de kaart zelf. */
const TURNED_WIDTH = 1.25;

/**
 * Een hand kaarten in een waaier: over elkaar, op een kleine boog. Zet er `[dgFanCard]`-knoppen in. De
 * waaier past altijd in de breedte; blijft er per kaart te weinig over om hem aan te tikken, dan komen er
 * meer rijen. De maat van een kaart is `--card` (breedte) met `--ratio` (hoogte gedeeld door breedte).
 */
@Component({
  selector: 'dg-card-fan',
  encapsulation: ViewEncapsulation.None,
  styleUrl: './card-fan.scss',
  host: {
    '[style.--rows]': 'rows()',
    '[style.--gaps]': 'shape().gaps',
    '[style.--turn]': 'shape().turn + "deg"',
    '[style.--bend]': 'shape().bend',
  },
  template: `<ng-content />`,
})
export class CardFan {
  readonly count = input.required<number>();
  /** Zoveel pixels van een kaart moeten minstens zichtbaar blijven. */
  readonly minStep = input(29);

  /** De gemeten breedtes van de waaier en van een kaart. */
  private readonly size = signal<{ width: number; card: number } | null>(null);

  protected readonly rows = computed(() => {
    const size = this.size();
    if (!size?.width || !size.card) {
      return 1;
    }
    const room = size.width - size.card * TURNED_WIDTH;
    const perRow = Math.max(1, Math.floor(room / this.minStep()) + 1);
    return Math.max(1, Math.ceil(this.count() / perRow));
  });
  private readonly perRow = computed(() => Math.ceil(this.count() / this.rows()));

  protected readonly shape = computed(() => {
    const gaps = Math.max(1, this.perRow() - 1);
    const turn = Math.min(MAX_TURN, MAX_SPREAD / gaps);
    // Op een cirkel zakt een kaart met het kwadraat van de afstand tot het midden.
    return { gaps, turn, bend: (turn * Math.PI) / 360 };
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() =>
        this.size.set({
          width: host.clientWidth,
          card: host.querySelector<HTMLElement>('.fan-card')?.offsetWidth ?? 0,
        }),
      );
      observer.observe(host);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** De rij van een kaart, en zijn plek ten opzichte van het midden van die rij. */
  place(index: number): { row: number; offset: number } {
    const perRow = Math.max(1, this.perRow());
    const row = Math.floor(index / perRow);
    const inRow = Math.min(perRow, this.count() - row * perRow);
    return { row, offset: index - row * perRow - (inRow - 1) / 2 };
  }
}

/** Een kaart in de waaier: een knop die zelf de voorkant van de kaart bevat. */
@Directive({
  selector: 'button[dgFanCard]',
  host: {
    class: 'fan-card',
    '[class.fan-card--lifted]': 'lifted()',
    '[class.fan-card--dimmed]': 'dimmed()',
    '[class.fan-card--ready]': 'ready()',
    '[style.--row]': 'place().row',
    '[style.--t]': 'place().offset',
  },
})
export class FanCard {
  private readonly fan = inject(CardFan);

  readonly dgFanCard = input.required<number>();
  /** Gekozen: de kaart steekt boven de andere uit. */
  readonly lifted = input(false);
  /** Mag nu niet gespeeld worden. */
  readonly dimmed = input(false);
  /** Mag nu gespeeld worden: komt `--ready-up` omhoog (zonder die maat blijft hij liggen). */
  readonly ready = input(false);

  protected readonly place = computed(() => this.fan.place(this.dgFanCard()));
}
