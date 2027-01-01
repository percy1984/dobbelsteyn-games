import { Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { Avatar } from '../../shared/avatar/avatar';
import { CardBackFan } from '../cards/card-back-fan';
import { CityBuilding } from './city-building';
import { CityPlayerView } from './city-cards';
import { CityEmblem } from './city-emblem';
import { ROLE_COLORS } from './city-role-card';

/** Een speler in het kort: gezicht, kroon, goud, kaarten, rol en de stad als skyline. Tikken opent de stad. */
@Component({
  selector: 'dg-city-player',
  imports: [Avatar, CardBackFan, CityBuilding, CityEmblem],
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
      <span class="player__face" aria-hidden="true">
        <dg-avatar [name]="name()" [bot]="bot()" [seat]="player().seat" />
        @if (crown()) {
          <dg-city-emblem class="player__crown" kind="crown" />
        }
      </span>
      <span class="player__name" aria-hidden="true">{{ name() }}</span>
      <span class="player__stock" aria-hidden="true">
        <span class="coin">{{ player().gold }}</span>
        <dg-card-back-fan
          [attr.data-spot]="'seat-' + player().seat"
          [count]="player().cards"
          class="player__cards"
        />
      </span>
      <span class="player__city" aria-hidden="true" [style.--n]="player().city.length">
        @for (building of player().city; track building) {
          <span class="chip" [attr.data-spot]="'city-' + player().seat + '-' + building"
            ><dg-city-building [card]="building"
          /></span>
        }
        @for (lot of lots(); track lot) {
          <span class="lot"></span>
        }
      </span>
      <span class="player__count" aria-hidden="true">{{ player().city.length }}/{{ size() }}</span>
      @if (roles().length > 0) {
        <span class="player__roles" aria-hidden="true">
          @for (role of roles(); track role) {
            <span class="player__role" [style.background]="tint[role]"
              ><dg-city-emblem [kind]="role"
            /></span>
          }
        </span>
      }
      <span class="sr-only">{{ spoken() }}</span>
    </button>
  `,
})
export class CityPlayer {
  private readonly i18n = inject(I18n);

  readonly player = input.required<CityPlayerView>();
  readonly name = input.required<string>();
  readonly bot = input(false);
  /** Zoveel gebouwen maken een stad vol. */
  readonly size = input(8);
  /** Bij jezelf ook de rollen die nog niet geroepen zijn. */
  readonly roles = input<readonly number[]>([]);
  readonly crown = input(false);
  readonly turn = input(false);
  readonly me = input(false);
  readonly details = output<void>();

  protected readonly tint = ROLE_COLORS;
  /** De lege kavels die nog vol moeten. */
  protected readonly lots = computed(() =>
    Array.from({ length: Math.max(0, this.size() - this.player().city.length) }, (_, i) => i),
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
