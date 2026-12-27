import { Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { CardBackFan } from '../cards/card-back-fan';
import { CityPlayerView, colorOf, priceOf } from './city-cards';
import { CityEmblem } from './city-emblem';

/** Een speler in het kort: naam, kroon, goud, kaarten, rol en de stad. Tikken opent de hele stad. */
@Component({
  selector: 'dg-city-player',
  imports: [CardBackFan, CityEmblem],
  styleUrl: './city-player.scss',
  template: `
    <button
      type="button"
      class="player"
      [class.player--turn]="turn()"
      [class.player--me]="me()"
      [attr.aria-current]="turn() ? 'true' : null"
      (click)="details.emit()"
    >
      <span class="player__head" aria-hidden="true">
        @if (crown()) {
          <dg-city-emblem class="player__crown" kind="crown" />
        }
        <span class="player__name">{{ name() }}</span>
        @for (role of roles(); track role) {
          <span class="player__role"><dg-city-emblem [kind]="role" />{{ role }}</span>
        }
      </span>
      <span class="player__city" aria-hidden="true">
        <span class="player__count"><dg-city-emblem kind="gold" />{{ player().gold }}</span>
        <span class="player__count"
          ><dg-card-back-fan [attr.data-spot]="'seat-' + player().seat" [count]="player().cards"
        /></span>
        @for (building of city(); track building.card) {
          <span
            class="chip city-{{ building.color }}"
            [attr.data-spot]="'city-' + player().seat + '-' + building.card"
            ><dg-city-emblem [kind]="building.color" />{{ building.price }}</span
          >
        }
      </span>
      <span class="sr-only">{{ spoken() }}</span>
    </button>
  `,
})
export class CityPlayer {
  private readonly i18n = inject(I18n);

  readonly player = input.required<CityPlayerView>();
  readonly name = input.required<string>();
  /** Bij jezelf ook de rollen die nog niet geroepen zijn. */
  readonly roles = input<readonly number[]>([]);
  readonly crown = input(false);
  readonly turn = input(false);
  readonly me = input(false);
  readonly details = output<void>();

  protected readonly city = computed(() =>
    this.player().city.map((card) => ({ card, color: colorOf(card), price: priceOf(card) })),
  );

  protected readonly spoken = computed(() => {
    const player = this.player();
    const text = (key: string, params = {}): string =>
      this.i18n.t(`game.stad-en-kroon.${key}` as TranslationKey, params);
    return [
      text('player.spoken', {
        name: this.name(),
        gold: player.gold,
        cards: player.cards,
        buildings: player.city.length,
      }),
      ...(this.crown() ? [text('player.crown')] : []),
      ...this.roles().map((role) => text(`role.${role}`)),
      ...(this.turn() ? [text('player.turn')] : []),
    ].join(', ');
  });
}
