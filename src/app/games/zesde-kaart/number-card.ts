import { Component, computed, input } from '@angular/core';

/** Strafpunten van een kaart, gelijk aan `SixthCard::pointsOf()` op de server. */
export function pointsOf(card: number): number {
  if (card === 55) {
    return 7;
  }
  return card % 11 === 0 ? 5 : card % 10 === 0 ? 3 : card % 5 === 0 ? 2 : 1;
}

export function sumPoints(cards: readonly number[]): number {
  return cards.reduce((sum, card) => sum + pointsOf(card), 0);
}

/** Een kaart van Zesde kaart: het getal groot, de strafpunten eronder. Alleen beeld. */
@Component({
  selector: 'dg-number-card',
  styleUrl: './number-card.scss',
  host: { 'aria-hidden': 'true', '[attr.data-points]': 'points()' },
  template: `
    <span class="number">{{ card() }}</span>
    <!-- De punten komen uit de stijl: zo is het getal de enige tekst, gelijk aan het begin van het label. -->
    <span class="points" [attr.data-points]="points()"></span>
  `,
})
export class NumberCard {
  readonly card = input.required<number>();
  protected readonly points = computed(() => pointsOf(this.card()));
}
