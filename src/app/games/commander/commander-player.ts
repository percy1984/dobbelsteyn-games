import { Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CommanderCard } from './commander-card';
import { CardInfo, CardState, PlayerState, groupCards, infoOf, isLand } from './commander-view';

export type ZoneName = 'graveyard' | 'exile' | 'seen' | 'shown';

/** Het vak van een speler: leven en andere standen, wat er op tafel ligt en de losse stapels. */
@Component({
  imports: [CommanderCard],
  selector: 'dg-commander-player',
  styleUrl: './commander-player.scss',
  host: {
    '[class.active]': 'active()',
    '[class.own]': 'own()',
    '[class.lost]': 'player().lost',
  },
  template: `
    <header>
      <button
        type="button"
        class="who"
        [class.who--sel]="player().sel"
        [class.who--chosen]="player().chosen"
        (click)="playerTapped.emit(player())"
      >
        <span class="life">{{ player().life }}</span>
        <span class="sr-only">{{ i18n.t('game.commander.player.life') }}</span>
        <span class="name">{{ player().name }}</span>
        <span class="facts">{{ facts() }}</span>
        <span class="sr-only">{{ label() }}</span>
      </button>
      @if (extras()) {
        <span class="extras">{{ extras() }}</span>
      }
      <div class="zones">
        @for (card of player().command; track card.id) {
          <dg-commander-card
            class="chief"
            [card]="card"
            [info]="info(card)"
            (tapped)="cardTapped.emit($event)"
            (seen)="seen.emit($event)"
          />
        }
        @for (zone of zones(); track zone.name) {
          <button
            type="button"
            class="zone"
            [class.zone--sel]="zone.usable"
            (click)="zoneTapped.emit(zone.name)"
          >
            {{ zone.text }}
          </button>
        }
      </div>
    </header>
    <div class="field">
      @for (row of rows(); track $index) {
        <div class="row" [class.row--lands]="$index === (own() ? 1 : 0)">
          @for (group of row; track group.card.id) {
            <dg-commander-card
              [class.attached]="group.attached"
              [placed]="true"
              [style.z-index]="group.attached ? 90 - $index : 100"
              [card]="group.card"
              [info]="info(group.card)"
              [count]="group.count"
              (tapped)="cardTapped.emit($event)"
              (seen)="seen.emit($event)"
            />
          }
        </div>
      }
    </div>
  `,
})
export class CommanderPlayer {
  protected readonly i18n = inject(I18n);

  readonly player = input.required<PlayerState>();
  readonly defs = input.required<readonly CardInfo[]>();
  readonly own = input(false);
  /** Deze speler is aan de beurt. */
  readonly active = input(false);
  readonly cardTapped = output<CardState>();
  readonly playerTapped = output<PlayerState>();
  readonly zoneTapped = output<ZoneName>();
  readonly seen = output<CardState>();

  protected readonly facts = computed(() =>
    this.i18n.t('game.commander.player.facts', {
      hand: this.player().hand,
      library: this.player().library,
    }),
  );
  protected readonly extras = computed(() => {
    const { counters, mana, commanderDamage } = this.player();
    return [
      ...Object.entries(mana ?? {}).map(([color, n]) => `${n} ${color}`),
      ...Object.entries(counters ?? {}).map(([name, n]) => `${name}: ${n}`),
      ...(commanderDamage ?? []).map(({ name, n }) =>
        this.i18n.t('game.commander.player.damage', { name, count: n }),
      ),
    ].join(' · ');
  });
  protected readonly label = computed(() => {
    const { lost, sel } = this.player();
    return [
      this.active() ? this.i18n.t('game.commander.player.turn') : '',
      lost ? this.i18n.t('game.commander.player.lost') : '',
      sel ? this.i18n.t('game.commander.player.pick') : '',
    ]
      .filter(Boolean)
      .join(', ');
  });
  protected readonly zones = computed(() => {
    const player = this.player();
    return (['graveyard', 'exile', 'seen', 'shown'] as const)
      .map((name) => ({ name, cards: player[name] ?? [] }))
      .filter(({ cards }) => cards.length > 0)
      .map(({ name, cards }) => ({
        name,
        text: this.i18n.t(`game.commander.zone.${name}`, { count: cards.length }),
        usable: cards.some((card) => card.sel || card.act),
      }));
  });
  /** Landen liggen het dichtst bij de speler: bij jou onderaan, bij een ander bovenaan. */
  protected readonly rows = computed(() => {
    const cards = this.player().battlefield;
    const byId = new Map(cards.map((card) => [card.id, card]));
    const land = (card: CardState): boolean => isLand(byId.get(card.on ?? -1) ?? card, this.defs());
    const lands = groupCards(cards.filter(land));
    const others = groupCards(cards.filter((card) => !land(card)));
    return this.own() ? [others, lands] : [lands, others];
  });

  protected info(card: CardState): CardInfo | null {
    return infoOf(card, this.defs());
  }
}
