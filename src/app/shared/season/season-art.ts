import { Component, Service, computed, inject, input, signal } from '@angular/core';
import type { ArtName, Shape } from './season-art.data';
import type { SeasonLook } from './season-looks';
import { Season } from '../../core/season/season';

interface Wardrobe {
  readonly art: Readonly<Record<ArtName, readonly Shape[]>>;
  readonly looks: Readonly<Record<string, SeasonLook | undefined>>;
}

/** De tekeningen en aankleding, na de eerste weergave geladen zodat de app er niet op hoeft te wachten. */
@Service()
export class SeasonWardrobe {
  private readonly season = inject(Season);
  private readonly loaded = signal<Wardrobe | null>(null);

  readonly art = computed(() => this.loaded()?.art);
  readonly looks = computed(() => this.loaded()?.looks);
  /** De aankleding van nu, of `undefined` zonder thema (of zolang hij nog laadt). */
  readonly look = computed(() => this.looks()?.[this.season.look()]);

  constructor() {
    Promise.all([import('./season-art.data'), import('./season-looks')]).then(
      ([{ SEASON_ART }, { SEASON_LOOKS }]) =>
        this.loaded.set({ art: SEASON_ART, looks: SEASON_LOOKS }),
      // Geen verbinding: dan blijft de versiering weg, de kleuren zijn er al.
      () => undefined,
    );
  }
}

/** Eén tekening uit een thema, als losse vormen in een svg van 32 bij 32. */
@Component({
  // Een attribuut op een <g>: een eigen element kan niet binnen een svg.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: '[dgSeasonArt]',
  template: `
    @for (shape of shapes(); track $index) {
      @if (shape[2]) {
        <svg:path
          fill="none"
          stroke-linecap="round"
          stroke-linejoin="round"
          [attr.stroke]="shape[0]"
          [attr.stroke-width]="shape[2]"
          [attr.d]="shape[1]"
        />
      } @else {
        <svg:path [attr.fill]="shape[0]" [attr.d]="shape[1]" />
      }
    }
  `,
})
export class SeasonShapes {
  private readonly wardrobe = inject(SeasonWardrobe);
  readonly name = input.required<ArtName>({ alias: 'dgSeasonArt' });
  protected readonly shapes = computed(() => this.wardrobe.art()?.[this.name()] ?? []);
}

/** Een tekening als los plaatje. Alleen beeld. */
@Component({
  selector: 'dg-season-art',
  imports: [SeasonShapes],
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: block;
      aspect-ratio: 1;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      overflow: visible;
    }
  `,
  template: `<svg viewBox="0 0 32 32" focusable="false"><g [dgSeasonArt]="name()" /></svg>`,
})
export class SeasonArt {
  readonly name = input.required<ArtName>();
}
