import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/**
 * De knoppen na een ronde: verder, en wisselen tussen de punten en de tafel. Zet hem buiten het stuk dat
 * wisselt, dan blijft de focus op de knop. De eerste knop krijgt meteen de focus als je verder kunt.
 */
@Component({
  selector: 'dg-round-nav',
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem;
      /* Ook als de rest niet past blijven de knoppen in beeld. */
      position: sticky;
      z-index: 3;
      inset-block-end: 0;
      padding-block: 0.25rem;
    }
    .button {
      box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.5);
      flex: 0 1 auto;
      min-inline-size: 0;
      padding-inline: 1rem;
      font-size: 1rem;
      line-height: 1.15;
    }
  `,
  template: `
    @if (next()) {
      <button #main type="button" class="button" (click)="proceed.emit()">
        {{ i18n.t('summary.next') }}
      </button>
    }
    <button type="button" class="button button--secondary" (click)="toggled.emit()">
      {{ label() }}
    </button>
  `,
})
export class RoundNav {
  protected readonly i18n = inject(I18n);

  /** Ligt nu de tafel in beeld? */
  readonly cards = input.required<boolean>();
  readonly next = input(false);
  /** Zijn er aan het eind nog kaarten in handen, of is er alleen de tafel te zien? */
  readonly hands = input(true);
  readonly toggled = output<void>();
  readonly proceed = output<void>();

  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  protected readonly label = computed(() =>
    this.i18n.t(this.cards() ? 'summary.points' : this.hands() ? 'summary.cards' : 'summary.table'),
  );

  constructor() {
    afterNextRender(() => this.main()?.nativeElement.focus({ preventScroll: true }));
  }
}
