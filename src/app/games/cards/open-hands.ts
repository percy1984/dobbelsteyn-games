import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, computed, contentChild, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';
import { cardLabel } from './card-label';
import { PlayingCard } from './playing-card';

/** Wat iemand aan het eind van de ronde nog in zijn hand had. */
export interface OpenHand {
  readonly seat: number;
  readonly cards: readonly string[];
}

/**
 * De handen van alle spelers, open op tafel na een ronde. Wie uit is, staat groot bovenaan en krijgt een
 * teken bij zijn naam. Een spel met eigen kaarten geeft een `<ng-template let-card>` mee, en `labelOf`.
 */
@Component({
  selector: 'dg-open-hands',
  imports: [Avatar, NgTemplateOutlet, PlayingCard],
  styleUrl: './open-hands.scss',
  template: `
    <p class="headline" [class.headline--out]="out() !== null" aria-live="polite">
      {{ headline() }}
    </p>
    <ul class="hands" [attr.aria-label]="i18n.t('summary.hands')">
      @for (hand of rows(); track hand.seat) {
        <li class="hand" [class.hand--out]="hand.out">
          <span class="who">
            <dg-avatar [name]="hand.name" [bot]="hand.bot" [seat]="hand.seat" />
            <span class="name">{{ hand.name }}</span>
          </span>
          @if (hand.cards.length) {
            <span class="sr-only">{{ hand.label }}</span>
            <span class="strip" aria-hidden="true">
              @for (card of hand.cards; track $index) {
                <span class="slot">
                  <span class="face">
                    @if (face(); as face) {
                      <ng-container
                        [ngTemplateOutlet]="face"
                        [ngTemplateOutletContext]="{ $implicit: card }"
                      />
                    } @else {
                      <dg-card [card]="card" />
                    }
                  </span>
                </span>
              }
            </span>
          } @else if (hand.out) {
            <strong class="badge">{{ i18n.t('summary.out') }}</strong>
          } @else {
            <span>{{ i18n.t('summary.noCards') }}</span>
          }
        </li>
      }
    </ul>
  `,
})
export class OpenHands {
  protected readonly i18n = inject(I18n);

  readonly hands = input.required<readonly OpenHand[]>();
  readonly seats = input<readonly SeatView[]>([]);
  /** Wie uit is, of null als de ronde anders eindigde. */
  readonly out = input<number | null>(null);
  readonly headline = input.required<string>();
  readonly labelOf = input<(card: string) => string>((card) => cardLabel(this.i18n, card));

  protected readonly face = contentChild(TemplateRef);
  protected readonly rows = computed(() =>
    this.hands().map((hand) => {
      const seat = this.seats().find((other) => other.seatNo === hand.seat);
      return {
        ...hand,
        name: seat?.name ?? '',
        bot: seat?.kind === 'bot',
        out: hand.seat === this.out(),
        label: hand.cards.map((card) => this.labelOf()(card)).join(', '),
      };
    }),
  );
}
