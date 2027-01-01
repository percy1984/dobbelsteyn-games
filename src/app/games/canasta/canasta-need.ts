import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/** Hoeveel punten je nog nodig hebt voor je eerste combinaties, met wat er al klaarligt. */
@Component({
  selector: 'dg-canasta-need',
  host: { role: 'status', '[class.enough]': 'left() === 0' },
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
      padding: 0.1875rem 0.5rem;
      border-radius: 0.75rem;
      background: rgb(0 0 0 / 0.42);
      color: var(--dg-text);
      font-size: clamp(0.8125rem, 1.8vh, 1rem);
      font-weight: 700;
      line-height: 1.3;
      text-align: center;
    }
    .bar {
      position: absolute;
      inset-block-end: 0;
      inset-inline-start: 0;
      block-size: 0.25rem;
      background: var(--dg-accent);
      transition: inline-size 300ms ease-out;
    }
    :host(.enough) {
      box-shadow: inset 0 0 0 2.5px var(--dg-accent);
    }
  `,
  template: `
    {{ text() }}
    <span class="bar" [style.inline-size.%]="part()"></span>
  `,
})
export class CanastaNeed {
  private readonly i18n = inject(I18n);

  readonly points = input.required<number>();
  readonly minimum = input.required<number>();
  /** Gaat het om het pakken van de stapel? Dan tellen alleen de kaarten uit je hand. */
  readonly withPile = input(false);

  protected readonly left = computed(() => Math.max(this.minimum() - this.points(), 0));
  protected readonly part = computed(() => Math.min(100, (this.points() / this.minimum()) * 100));
  protected readonly text = computed(() => {
    const params = { points: this.points(), minimum: this.minimum(), left: this.left() };
    if (this.points() === 0) {
      return this.i18n.t('game.canasta.need', params);
    }
    if (this.withPile()) {
      return this.i18n.t(
        this.left() ? 'game.canasta.need.pile' : 'game.canasta.need.pileEnough',
        params,
      );
    }
    return this.i18n.t('game.canasta.need.staged', params);
  });
}
