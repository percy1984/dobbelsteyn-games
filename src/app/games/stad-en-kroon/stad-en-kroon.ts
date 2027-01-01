import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Fx, FxKind } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { CardFan, FanCard } from '../cards/card-fan';
import { Box, CardFlights, FLIGHT_MS, Flight, STAGGER_MS } from '../cards/card-flights';
import { Avatar } from '../../shared/avatar/avatar';
import { Modal } from '../../shared/modal/modal';
import { ScoreTable } from '../shared/score-table';
import { TablePlayback } from '../shared/table-playback';
import {
  Building,
  CityColor,
  CityPlayerView,
  CityView,
  INCOME,
  ROLES,
  RoleCall,
  colorOf,
  priceOf,
} from './city-cards';
import { CityEmblem } from './city-emblem';
import { CityPlayer } from './city-player';
import { CityRoleCard, ROLE_COLORS } from './city-role-card';
import { CityScene, Scene } from './city-scene';
import { CityTile } from './city-tile';

/** Wat er te zien is. Tijdens het afspelen loopt de view daarop voor. */
interface Table {
  readonly round: number;
  readonly players: readonly CityPlayerView[];
  readonly crown: number;
  readonly turn: number | null;
  readonly role: number | null;
  readonly open: readonly number[];
  readonly murdered: number | null;
  readonly robbed: number | null;
  readonly revealed: readonly RoleCall[];
  readonly hand: readonly Building[];
  readonly myRoles: readonly number[];
}

/** Wat je aan het kiezen bent. `cards` zijn plekken in je hand of in de getrokken kaarten. */
interface Choice {
  readonly panel: 'name' | 'swap' | 'exchange' | 'destroy' | null;
  readonly role: number | null;
  readonly cards: readonly number[];
  readonly seat: number | null;
  readonly building: Building | null;
}

const NOTHING: Choice = { panel: null, role: null, cards: [], seat: null, building: null };

const EVENT_MS: Readonly<Record<string, number>> = {
  roundStarted: 1300,
  chose: 350,
  called: 1200,
  murder: 1600,
  steal: 1600,
  robbed: 1500,
  crowned: 900,
  tookGold: 550,
  drew: 550,
  built: 1100,
  destroyed: 1500,
  swapped: 1300,
  exchanged: 800,
  workshop: 700,
  pawned: 500,
  cityComplete: 1500,
};

type Icon = CityColor | 'gold' | 'card' | null;

/** Het geluid bij een gebeurtenis op tafel. */
const EVENT_FX: Readonly<Record<string, FxKind>> = {
  roundStarted: 'card',
  chose: 'card',
  called: 'pop',
  murder: 'boom',
  steal: 'bad',
  robbed: 'coin',
  crowned: 'magic',
  tookGold: 'coin',
  drew: 'card',
  built: 'place',
  destroyed: 'boom',
  swapped: 'card',
  exchanged: 'card',
  workshop: 'card',
  pawned: 'coin',
  cityComplete: 'magic',
};

let lastScene = 0;

/** Wat er bij een gebeurtenis midden op tafel te zien is. */
function sceneOf(
  event: GameEvent,
  role: number | undefined,
  card: Building,
  amount: number,
): Scene {
  const key = ++lastScene;
  switch (event.type) {
    case 'called':
      return { key, kind: event['murdered'] ? 'murder' : 'call', role };
    case 'murder':
    case 'steal':
      return { key, kind: event.type, role };
    case 'built':
    case 'destroyed':
      return { key, kind: event.type, card };
    case 'tookGold':
    case 'robbed':
      return { key, kind: 'gold', amount };
    case 'pawned':
      return { key, kind: 'gold', amount: 1 };
    case 'roundStarted':
    case 'crowned':
    case 'cityComplete':
      return { key, kind: 'crown' };
    default:
      return { key, kind: 'cards', amount };
  }
}

/** De tafel van Stad en Kroon: de rollen, alle steden, en wat je in je beurt kunt doen. */
@Component({
  selector: 'dg-stad-en-kroon',
  imports: [
    Avatar,
    CardFan,
    CardFlights,
    CityEmblem,
    CityPlayer,
    CityRoleCard,
    CityScene,
    CityTile,
    FanCard,
    Modal,
    ScoreTable,
  ],
  styleUrl: './stad-en-kroon.scss',
  template: `
    @if (state(); as state) {
      <div class="game" [class.game--over]="over()">
        <dg-card-flights>
          <ng-template let-card>
            <dg-city-tile [card]="card" />
          </ng-template>
        </dg-card-flights>
        <div class="bar">
          <button type="button" class="icon-button bar__help" (click)="helpOpen.set(true)">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M8.5 9a3.5 3.5 0 1 1 5 3.200q-1.500.8-1.500 2.300M12 18.500v.01" />
            </svg>
            <span class="sr-only">{{ text('help') }}</span>
          </button>
          <p class="meta" data-spot="deck">
            {{ text('meta', { round: table().round, size: state.size, deck: state.deck }) }}
          </p>
        </div>

        <div class="table">
          <ol class="roles" [attr.aria-label]="text('roles')">
            @for (role of roles(); track role.role) {
              <li
                class="role role--{{ role.status }}"
                [class.role--mine]="role.mine"
                [class.role--current]="role.current"
                [style.--role]="tint[role.role]"
              >
                <dg-city-emblem [kind]="role.role" />
                <span aria-hidden="true">{{ role.role }}</span>
                @if (role.robbed) {
                  <dg-city-emblem class="role__robbed" kind="gold" />
                }
                <span class="sr-only">{{ role.label }}</span>
              </li>
            }
          </ol>
          <div
            class="players"
            role="group"
            [attr.aria-label]="text('players')"
            [style.--columns]="columns()"
          >
            @for (player of players(); track player.seat) {
              <dg-city-player
                [class.players__me]="player.me"
                [player]="player.view"
                [name]="player.name"
                [bot]="player.bot"
                [size]="state.size"
                [roles]="player.roles"
                [crown]="player.crown"
                [turn]="player.turn"
                [me]="player.me"
                (details)="detail.set(player.seat)"
              />
            }
          </div>
        </div>

        <div
          #board
          class="board"
          role="group"
          [tabindex]="over() ? 0 : -1"
          [attr.aria-label]="text('board')"
        >
          <div class="message">
            <p aria-live="polite">{{ message() }}</p>
          </div>
          <p class="sr-only" aria-live="polite">{{ news() }}</p>

          @if (scores(); as scores) {
            <dg-score-table
              [caption]="text('scores')"
              [columns]="scores.columns"
              [rows]="scores.rows"
              [seats]="seats()"
            />
          } @else {
            @if (roleChoices().length > 0) {
              <div
                class="choices choices--roles"
                [class.choices--many]="roleChoices().length > 3"
                [class.choices--crowd]="roleChoices().length > 5"
                role="group"
                [attr.aria-label]="text('roles')"
                [style.--cols]="roleGrid().columns"
                [style.--rows]="roleGrid().rows"
                [style.--count]="roleChoices().length"
              >
                @for (role of roleChoices(); track role.role) {
                  <button
                    type="button"
                    class="pick"
                    [class.pick--selected]="choice().role === role.role"
                    [class.pick--dim]="choice().role !== null && choice().role !== role.role"
                    [attr.aria-pressed]="choice().role === role.role"
                    [style.--i]="$index"
                    (click)="change({ role: role.role })"
                  >
                    <dg-city-role-card [role]="role.role" />
                    @if (role.passed) {
                      <span class="pick__note">{{ text('passed') }}</span>
                    }
                  </button>
                }
              </div>
            }
            @if (drawn(); as drawn) {
              <div class="choices choices--tiles" role="group" [attr.aria-label]="text('drawn')">
                @for (card of drawn; track $index) {
                  <button
                    type="button"
                    class="pick"
                    [class.pick--selected]="choice().cards.includes($index)"
                    [attr.aria-pressed]="choice().cards.includes($index)"
                    [style.--i]="$index"
                    (click)="toggle($index, state.options?.keep ?? 1)"
                  >
                    <dg-city-tile [card]="card" />
                  </button>
                }
              </div>
            }
            @if (choice().panel === 'swap') {
              <div class="choices choices--people" role="group" [attr.aria-label]="text('swap')">
                @for (player of others(); track player.seat) {
                  <button
                    type="button"
                    class="pick pick--person"
                    [class.pick--selected]="choice().seat === player.seat"
                    [attr.aria-pressed]="choice().seat === player.seat"
                    (click)="change({ seat: player.seat })"
                  >
                    <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                    <span class="pick__name">{{ player.name }}</span>
                    <span class="pick__note">{{
                      text('cards', { count: player.view.cards })
                    }}</span>
                  </button>
                }
              </div>
            }
            @if (choice().panel === 'destroy') {
              @for (target of targets(); track target.seat) {
                <div class="target" role="group" [attr.aria-label]="target.name">
                  <p class="target__name" aria-hidden="true">{{ target.name }}</p>
                  <div class="choices choices--small">
                    @for (card of target.cards; track card) {
                      <button
                        type="button"
                        class="pick"
                        [class.pick--selected]="
                          choice().seat === target.seat && choice().building === card
                        "
                        [attr.aria-pressed]="
                          choice().seat === target.seat && choice().building === card
                        "
                        (click)="change({ seat: target.seat, building: card })"
                      >
                        <dg-city-tile [card]="card" [cost]="price(card) - 1" />
                      </button>
                    }
                  </div>
                </div>
              }
            }

            @if (scene(); as scene) {
              <dg-city-scene class="scene" [scene]="scene" />
            }

            @if (choice().panel === null || choice().panel === 'exchange') {
              <div class="hand" data-spot="hand" role="group" [attr.aria-label]="text('hand')">
                @if (table().hand.length > 0) {
                  <dg-card-fan [count]="table().hand.length" [minStep]="44">
                    @for (card of table().hand; track $index) {
                      <button
                        type="button"
                        [dgFanCard]="$index"
                        [attr.data-card]="card"
                        [lifted]="!drawn() && choice().cards.includes($index)"
                        [dimmed]="unaffordable(card)"
                        [attr.aria-pressed]="!drawn() && choice().cards.includes($index)"
                        [disabled]="drawn() !== null"
                        (click)="toggle($index, choice().panel === 'exchange' ? 99 : 1)"
                      >
                        <dg-city-tile [card]="card" />
                      </button>
                    }
                  </dg-card-fan>
                } @else {
                  <p class="hand__empty">{{ text('hand.empty') }}</p>
                }
              </div>
            }

            <div class="actions" [style.--role]="tint[state.role ?? 0]">
              @for (action of actions(); track action.id) {
                <button
                  type="button"
                  class="button"
                  [class.button--secondary]="action.secondary"
                  [disabled]="action.disabled"
                  [class.button--gather]="action.icon"
                  [class.button--power]="action.power"
                  (click)="action.run()"
                >
                  @if (action.icon; as icon) {
                    @if (icon === 'gold' || icon === 'card') {
                      <span class="glyph glyph--{{ icon }}" aria-hidden="true"></span>
                    } @else {
                      <dg-city-emblem [kind]="icon" />
                    }
                  }
                  {{ action.text }}
                </button>
              }
            </div>
          }
        </div>

        <dg-modal
          [title]="detailPlayer()?.name ?? ''"
          [open]="detailPlayer() !== null"
          (closed)="detail.set(null)"
        >
          @if (detailPlayer(); as player) {
            <p>{{ player.summary }}</p>
            <ul class="buildings">
              @for (card of player.view.city; track card) {
                <li>
                  <dg-city-tile class="buildings__tile" aria-hidden="true" [card]="card" />
                  <span
                    >{{ building(card) }} ({{ text('color.' + color(card)) }})
                    @if (color(card) === 'purple') {
                      <br />{{ text('effect.' + card) }}
                    }
                  </span>
                </li>
              }
            </ul>
          }
        </dg-modal>
        <dg-modal [title]="text('help')" [open]="helpOpen()" (closed)="helpOpen.set(false)">
          <p>{{ text('help.round') }}</p>
          <p>{{ text('help.turn') }}</p>
          <ul class="buildings">
            @for (role of allRoles; track role) {
              <li>
                <dg-city-role-card class="buildings__tile" aria-hidden="true" [role]="role" />
                <span
                  ><strong>{{ text('role.' + role) }}</strong
                  >: {{ text('role.' + role + '.effect') }}</span
                >
              </li>
            }
          </ul>
          <p>{{ text('help.end', { size: state.size }) }}</p>
          <p>{{ text('help.draft') }}</p>
          <p>{{ text('help.screen') }}</p>
        </dg-modal>
      </div>
    }
  `,
})
export class StadEnKroon {
  private readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly board = viewChild<ElementRef<HTMLElement>>('board');
  private readonly flights = viewChild(CardFlights);
  private readonly injector = inject(Injector);

  protected readonly allRoles = ROLES;
  protected readonly color = colorOf;
  protected readonly price = priceOf;
  protected readonly tint = ROLE_COLORS;
  protected readonly helpOpen = signal(false);
  /** De speler van wie je de hele stad bekijkt. */
  protected readonly detail = signal<number | null>(null);

  protected readonly state = computed(() => this.view() as CityView | undefined);
  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      round: state?.round ?? 0,
      players: state?.players ?? [],
      crown: state?.crownSeat ?? -1,
      turn: state?.activeSeat ?? null,
      role: state?.role ?? null,
      open: state?.open ?? [],
      murdered: state?.murdered ?? null,
      robbed: state?.robbed ?? null,
      revealed: state?.revealed ?? [],
      hand: state?.hand ?? [],
      myRoles: state?.myRoles ?? [],
    };
  });
  private readonly announcement = signal('');
  /** Wat er tijdens het afspelen midden op tafel te zien is. */
  private readonly moment = signal<Scene | null>(null);
  protected readonly news = signal('');
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    (before, after) => {
      this.announcement.set('');
      this.moment.set(null);
      this.tellNewCards(before.hand, after.hand);
    },
    (event) => this.textOf(event),
  );
  protected readonly table = this.playback.table;

  protected readonly over = computed(() => !!this.state()?.result && !this.playback.playing());
  /** De eindstand. De kolom van de schatkamer staat er alleen als iemand die heeft. */
  protected readonly scores = computed(() => {
    const result = this.state()?.result;
    if (!result || !this.over()) {
      return null;
    }
    const treasury = result.scores.some((score) => score.treasury > 0);
    const keys = ['buildings', 'colors', 'complete', ...(treasury ? ['treasury'] : [])] as const;
    return {
      columns: keys.map((key) => this.text(`scores.${key}`)),
      rows: [...result.scores]
        .sort((a, b) => b.buildings - a.buildings || b.gold - a.gold)
        .map((score) => ({
          seat: score.seat,
          total: score.total,
          cells: keys.map((key) => score[key as 'buildings']),
        })),
    };
  });
  private readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  private readonly options = computed(() =>
    this.myTurn() ? (this.state()?.options ?? null) : null,
  );
  protected readonly drawn = computed(() => this.options()?.drawn ?? null);

  /** Je keuze blijft staan zolang jouw kaarten en mogelijkheden niet veranderen. */
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([
      state?.round,
      state?.called,
      state?.draft?.choices,
      state?.options,
      state?.hand,
      // Tijdens het afspelen staat nog de vorige hand in beeld.
      this.playback.playing(),
    ]);
  });
  protected readonly choice = linkedSignal<string, Choice>({
    source: this.position,
    computation: () => NOTHING,
  });

  protected readonly roles = computed(() => {
    const table = this.table();
    return ROLES.map((role) => {
      const call = table.revealed.find((entry) => entry.role === role);
      const mine = table.myRoles.includes(role);
      const status = table.open.includes(role)
        ? 'open'
        : table.murdered === role
          ? 'murdered'
          : call
            ? 'called'
            : 'hidden';
      return {
        role,
        mine,
        status,
        current: table.role === role,
        robbed: table.robbed === role,
        label: [
          this.text(`role.${role}`),
          ...(mine ? [this.text('roles.mine')] : []),
          ...(status === 'hidden' ? [] : [this.text(`roles.${status}`)]),
          ...(call && call.seat !== null ? [this.nameOf(call.seat)] : []),
          ...(table.robbed === role ? [this.text('roles.robbed')] : []),
        ].join(', '),
      };
    });
  });

  /** Iedereen in speelvolgorde vanaf jou, jijzelf als laatste (onderaan, het breedst). */
  protected readonly players = computed(() => {
    const table = this.table();
    const mine = table.players.findIndex((player) => player.seat === this.mySeatNo());
    return [...table.players.slice(mine + 1), ...table.players.slice(0, mine + 1)].map((view) => {
      const me = view.seat === this.mySeatNo();
      return {
        seat: view.seat,
        view,
        me,
        name: this.nameOf(view.seat),
        bot: this.seats().some((seat) => seat.seatNo === view.seat && seat.kind === 'bot'),
        crown: table.crown === view.seat,
        turn: !this.over() && table.turn === view.seat,
        roles: me ? table.myRoles : view.roles,
      };
    });
  });
  protected readonly others = computed(() => this.players().filter((player) => !player.me));

  protected readonly columns = computed(() => {
    const count = this.others().length;
    return count === 4 ? 2 : Math.max(1, Math.min(3, count));
  });

  protected readonly detailPlayer = computed(() => {
    const player = this.players().find((entry) => entry.seat === this.detail());
    return player
      ? {
          ...player,
          summary: this.text('player.summary', {
            gold: player.view.gold,
            cards: player.view.cards,
            points: player.view.points,
          }),
        }
      : null;
  });

  protected readonly roleChoices = computed(() => {
    const state = this.state();
    if (!state || !this.myTurn()) {
      return [];
    }
    const naming = this.choice().panel === 'name';
    const roles = state.draft ? state.draft.choices : naming ? (state.options?.name ?? []) : [];
    return roles.map((role) => ({ role, passed: naming && state.passed.includes(role) }));
  });

  /** Zo vullen de rolkaarten het vak: naast elkaar, of in twee rijen. */
  protected readonly roleGrid = computed(() => {
    const count = this.roleChoices().length;
    const columns = count <= 3 ? count : Math.ceil(count / 2);
    return { columns, rows: Math.ceil(count / columns) };
  });

  protected readonly targets = computed(() =>
    Object.entries(this.options()?.destroy ?? {}).map(([seat, cards]) => ({
      seat: Number(seat),
      name: this.nameOf(Number(seat)),
      cards,
    })),
  );

  /** De kaart die je in je hand hebt aangetikt (niet bij het omwisselen of kiezen van kaarten). */
  private readonly chosenCard = computed<Building | null>(() => {
    const { panel, cards } = this.choice();
    return panel === null && this.drawn() === null ? (this.table().hand[cards[0]] ?? null) : null;
  });

  /** De knoppen: wat er nu kan, of het bevestigen van een keuze. */
  protected readonly actions = computed(() => {
    const state = this.state();
    if (!state || !this.myTurn()) {
      return [];
    }
    const choice = this.choice();
    const confirm = (text: string, move: object | null, back = true) => [
      {
        id: 'confirm',
        text,
        icon: null,
        disabled: !move,
        secondary: false,
        run: () => void this.send(move),
      },
      ...(back
        ? [
            {
              id: 'back',
              text: this.text('back'),
              icon: null,
              power: false,
              disabled: false,
              secondary: true,
              run: () => this.open(null),
            },
          ]
        : []),
    ];
    const role = choice.role === null ? '' : this.text(`role.${choice.role}`);
    if (state.draft) {
      const kind = state.draft.dropping ? 'dropRole' : 'takeRole';
      return confirm(
        choice.role === null ? this.text(kind) : this.text(`${kind}.one`, { role }),
        choice.role === null ? null : { type: kind, role: choice.role },
        false,
      );
    }
    const options = state.options;
    if (!options) {
      return [];
    }
    if (options.drawn) {
      const cards = choice.cards.map((index) => (options.drawn as readonly Building[])[index]);
      return confirm(
        cards.length ? this.text('keep.one', { cards: this.names(cards) }) : this.text('keep'),
        cards.length === options.keep ? { type: 'keep', cards } : null,
        false,
      );
    }
    const kind = state.role === 1 ? 'murder' : 'steal';
    const name = choice.seat === null ? '' : this.nameOf(choice.seat);
    switch (choice.panel) {
      case 'name':
        return confirm(
          choice.role === null ? this.text(kind) : this.text(`${kind}.one`, { role }),
          choice.role === null ? null : { type: kind, role: choice.role },
        );
      case 'swap':
        return confirm(
          name ? this.text('swap.one', { name }) : this.text('swap'),
          name ? { type: 'swap', seat: choice.seat } : null,
        );
      case 'exchange':
        return confirm(
          this.text('exchange.count', { count: choice.cards.length }),
          choice.cards.length
            ? { type: 'exchange', cards: choice.cards.map((index) => state.hand[index]) }
            : null,
        );
      case 'destroy':
        return confirm(
          choice.building
            ? this.text('destroy.one', {
                card: this.building(choice.building),
                name,
                gold: priceOf(choice.building) - 1,
              })
            : this.text('destroy'),
          choice.building ? { type: 'destroy', seat: choice.seat, card: choice.building } : null,
        );
    }

    const card = this.chosenCard();
    const color = INCOME[state.role ?? 0];
    const send = (id: string, text: string, move: object, disabled = false) => ({
      id,
      text,
      power: false,
      icon: ({ gold: 'gold', cards: 'card', income: color } as Record<string, Icon>)[id] ?? null,
      disabled,
      secondary: id === 'endTurn' || id === 'pawn' || id === 'workshop',
      run: () => void this.send(move),
    });
    const panel = (id: 'name' | 'swap' | 'exchange' | 'destroy', text: string) => ({
      id,
      text,
      icon: null,
      power: true,
      disabled: false,
      secondary: false,
      run: () => this.open(id),
    });
    return [
      ...(options.name.length ? [panel('name', this.text(kind))] : []),
      ...(options.magic ? [panel('swap', this.text('swap'))] : []),
      ...(options.magic && state.hand.length ? [panel('exchange', this.text('exchange'))] : []),
      ...(options.income
        ? [
            send(
              'income',
              this.text('income', {
                gold: options.income,
                color: this.text(`color.${color}`),
              }),
              { type: 'income' },
            ),
          ]
        : []),
      ...(options.gather
        ? [
            send('gold', this.text('gold', { gold: state.role === 6 ? 3 : 2 }), {
              type: 'gather',
              what: 'gold',
            }),
            send('cards', this.text('draw'), { type: 'gather', what: 'cards' }, !options.cards),
          ]
        : []),
      ...(card && options.build.includes(card)
        ? [
            send('build', this.text('build', { card: this.building(card), gold: priceOf(card) }), {
              type: 'build',
              card,
            }),
          ]
        : []),
      ...(card && options.pawn
        ? [send('pawn', this.text('pawn', { card: this.building(card) }), { type: 'pawn', card })]
        : []),
      ...(options.workshop ? [send('workshop', this.text('workshop'), { type: 'workshop' })] : []),
      ...(this.targets().length ? [panel('destroy', this.text('destroy'))] : []),
      ...(options.end ? [send('endTurn', this.text('endTurn'), { type: 'endTurn' })] : []),
    ];
  });

  /** Het midden van de tafel, zolang daar geen keuzes liggen. */
  protected readonly scene = computed<Scene | null>(() => {
    if (this.playback.playing()) {
      return this.moment();
    }
    if (this.over() || this.choice().panel || this.drawn() || this.roleChoices().length) {
      return null;
    }
    const card = this.chosenCard();
    if (card) {
      return { key: -100 - this.choice().cards[0], kind: 'role', card };
    }
    const role = this.state()?.role ?? 0;
    return { key: -1 - role, kind: 'role', role };
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.playback.playing()) {
      return this.announcement();
    }
    if (!state) {
      return '';
    }
    if (state.result) {
      const names = state.result.winners.map((seat) => this.nameOf(seat)).join(', ');
      return this.text('winner', { names });
    }
    const card = this.chosenCard();
    if (card) {
      return this.aboutCard(card);
    }
    const name = this.nameOf(state.activeSeat ?? -1);
    if (!this.activeSeats().includes(this.mySeatNo())) {
      return state.role === null
        ? this.text('waiting.draft', { name })
        : this.text('waiting.turn', { name, role: this.text(`role.${state.role}`) });
    }
    const choice = this.choice();
    if (choice.role !== null) {
      return this.text(`role.${choice.role}.effect`);
    }
    if (state.draft) {
      return this.text(state.draft.dropping ? 'choose.drop' : 'choose.role');
    }
    const options = state.options;
    if (!options) {
      return '';
    }
    if (options.drawn) {
      const last = options.drawn[choice.cards[choice.cards.length - 1]];
      return last
        ? this.describe(last)
        : this.text(options.keep === 2 ? 'choose.keepTwo' : 'choose.keep');
    }
    if (choice.panel) {
      return this.text(`choose.${choice.panel}`);
    }
    const role = this.text(`role.${state.role}`);
    if (options.gather) {
      return this.text('turn.gather', { role });
    }
    return options.build.length
      ? this.text('turn.build', { role, count: options.buildsLeft })
      : this.text('turn.done', { role });
  });

  protected text(key: string, params: Record<string, string | number> = {}): string {
    return this.i18n.t(`game.stad-en-kroon.${key}` as TranslationKey, params);
  }

  protected building(card: Building): string {
    return this.text(`card.${card}`);
  }

  protected change(change: Partial<Choice>): void {
    this.choice.update((choice) => ({ ...choice, ...change }));
  }

  /** Kiest een kaart of laat hem los. Mag er maar een, dan vervangt de nieuwe de vorige. */
  protected toggle(index: number, max: number): void {
    this.choice.update((choice) => ({
      ...choice,
      cards: choice.cards.includes(index)
        ? choice.cards.filter((card) => card !== index)
        : [...choice.cards, index].slice(-max),
    }));
  }

  /** In je bouwbeurt worden de kaarten donker die je nu niet kunt bouwen. */
  protected unaffordable(card: Building): boolean {
    const options = this.options();
    return (
      !!options &&
      !options.gather &&
      !options.drawn &&
      this.choice().panel === null &&
      !options.build.includes(card)
    );
  }

  private open(panel: Choice['panel']): void {
    this.choice.set({ ...NOTHING, panel });
    this.keepFocus();
  }

  private async send(move: object | null): Promise<void> {
    if (!move || !this.myTurn()) {
      return;
    }
    this.flights()?.remember();
    await this.submit()(move);
    this.keepFocus();
  }

  /** Verdwijnt de knop waar je op stond, dan gaat de focus naar het speelveld. */
  private keepFocus(): void {
    afterNextRender(
      () => {
        if (!document.activeElement || document.activeElement === document.body) {
          this.board()?.nativeElement.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private names(cards: readonly Building[]): string {
    return cards.map((card) => this.building(card)).join(', ');
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  /** Wat een kaart doet, en in je beurt ook waarom je hem niet kunt bouwen. */
  private aboutCard(card: Building): string {
    const options = this.options();
    const me = this.state()?.players.find((player) => player.seat === this.mySeatNo());
    const reason = me?.city.includes(card)
      ? 'refused.double'
      : !options || options.build.includes(card)
        ? null
        : options.gather
          ? 'refused.gather'
          : options.buildsLeft < 1
            ? 'refused.built'
            : 'refused.gold';
    return this.describe(card) + (reason ? ` ${this.text(reason)}` : '');
  }

  /** Naam, kleur en prijs, en bij een paars gebouw het voordeel. */
  private describe(card: Building): string {
    const color = colorOf(card);
    const about = this.text('about', {
      card: this.building(card),
      color: this.text(`color.${color}`),
      gold: priceOf(card),
    });
    return color === 'purple' ? `${about} ${this.text(`effect.${card}`)}` : about;
  }

  private tellNewCards(before: readonly Building[], after: readonly Building[]): void {
    const left = [...before];
    const fresh = after.filter((card) => {
      const index = left.indexOf(card);
      return index < 0 || left.splice(index, 1).length === 0;
    });
    this.news.set(fresh.length ? this.text('hand.new', { cards: this.names(fresh) }) : '');
  }

  private changePlayer(seat: unknown, change: (player: CityPlayerView) => CityPlayerView): void {
    this.playback.update((table) => ({
      ...table,
      players: table.players.map((player) => (player.seat === seat ? change(player) : player)),
    }));
  }

  /** De melding bij een gebeurtenis, ook voor het log. */
  private textOf(event: GameEvent): string {
    const seat = event['seat'] as number | null;
    if (event.type === 'ended') {
      const names = (event['winners'] as readonly number[]).map((winner) => this.nameOf(winner));
      return this.text('winner', { names: names.join(', ') });
    }
    const role = event['role'] as number | undefined;
    const card = event['card'] as Building | undefined;
    const other = event['by'] ?? event['with'] ?? event['from'];
    let key = event.type;
    if (event.type === 'called' && seat === null) {
      key = event['murdered'] ? 'called.murdered' : 'called.nobody';
    }
    return this.text(`event.${key}`, {
      name: seat === null ? '' : this.nameOf(seat),
      other: this.nameOf((other as number | undefined) ?? -1),
      role: role ? this.text(`role.${role}`) : '',
      card: card ? this.building(card) : '',
      round: (event['round'] as number | undefined) ?? 0,
      gold: (event['gold'] as number | undefined) ?? 0,
      count: (event['count'] as number | undefined) ?? 0,
    });
  }

  /**
   * Laat de kaarten van een gebeurtenis vliegen, voordat `playEvent` de tafel aanpast. Een gebouw gaat
   * open uit de hand naar de stad; getrokken en geruilde kaarten blijven dicht.
   */
  private async flyEvent(event: GameEvent): Promise<boolean> {
    const flights = this.flights();
    if (!flights?.ready()) {
      return false;
    }
    const seat = event['seat'] as number;
    const card = event['card'] as Building;
    const count = (event['count'] as number | undefined) ?? 0;
    const cardsOf = (who: unknown): number =>
      this.table().players.find((player) => player.seat === who)?.cards ?? 0;
    const hand = (who: unknown): Box | null =>
      who === this.mySeatNo() ? flights.box('hand') : flights.box(`seat-${who as number}`);
    const deck = flights.box('deck');
    const small = deck && { ...deck, width: 20, height: 28 };
    const backs = (amount: number, from: Box | null, to: Box | null): Flight[] =>
      Array.from({ length: amount }, () => ({ card: null, from, to }));
    const before = this.table();
    let list: Flight[];

    switch (event.type) {
      case 'drew':
      case 'workshop':
        list = backs(count, small, hand(seat));
        break;
      case 'pawned':
        list = backs(1, hand(seat), small);
        break;
      case 'swapped': {
        const other = event['with'];
        list = [
          ...backs(cardsOf(seat), hand(seat), hand(other)),
          ...backs(cardsOf(other), hand(other), hand(seat)),
        ];
        break;
      }
      case 'exchanged':
        list = [...backs(count, hand(seat), small), ...backs(count, small, hand(seat))];
        break;
      case 'built': {
        const mine = seat === this.mySeatNo();
        const from = mine ? flights.own(card) : hand(seat);
        // Open op leesbare maat, ook als hij uit een kleine waaier komt.
        const size = { width: 84, height: 112 };
        this.changePlayer(seat, (player) => ({ ...player, cards: player.cards - 1 }));
        if (mine) {
          this.playback.update((table) => ({
            ...table,
            hand: table.hand.filter((_, index) => index !== table.hand.indexOf(card)),
          }));
        }
        const chip = flights.box(`seat-${seat}`);
        list = [{ card, from: from && { ...from, ...size }, to: chip && { ...chip, ...size } }];
        // De stad ligt naast de waaier van de speler.
        this.changePlayer(seat, (player) => ({ ...player, city: [...player.city, card] }));
        await flights.rendered();
        const target = flights.box(`city-${seat}-${card}`);
        list = [{ ...list[0], to: target ?? list[0].to }];
        this.changePlayer(seat, (player) => ({ ...player, city: player.city.slice(0, -1) }));
        break;
      }
      default:
        return false;
    }
    const pace = this.playback.pace();
    const flew = await flights.fly(list, {
      duration: FLIGHT_MS * pace,
      stagger: STAGGER_MS * pace,
    });
    // De gespeelde kaart is nu echt uit je hand; de rest zet `playEvent` zo meteen.
    this.playback.update((table) => ({ ...before, hand: table.hand }));
    return flew;
  }

  private async playEvent(event: GameEvent): Promise<void> {
    if (event.type === 'ended') {
      return;
    }
    const seat = event['seat'] as number | null;
    const role = event['role'] as number | undefined;
    const gold = (event['gold'] as number | undefined) ?? 0;
    const count = (event['count'] as number | undefined) ?? 0;
    const card = event['card'] as Building;
    this.moment.set(sceneOf(event, role, card, gold || count));
    const sound = EVENT_FX[event.type];
    if (sound) {
      this.fx.play(event['murdered'] ? 'bad' : sound);
    }
    let ms = EVENT_MS[event.type] ?? 600;
    this.announcement.set(this.textOf(event));
    if (this.flights()?.ready() === true && (await this.flyEvent(event))) {
      ms /= 3;
    }
    switch (event.type) {
      case 'roundStarted':
        this.playback.update((table) => ({
          ...table,
          round: event['round'] as number,
          open: event['open'] as readonly number[],
          players: table.players.map((player) => ({ ...player, roles: [] })),
          revealed: [],
          myRoles: [],
          murdered: null,
          robbed: null,
          role: null,
          turn: seat,
        }));
        break;
      case 'chose':
        this.playback.update((table) => ({ ...table, turn: seat }));
        break;
      case 'called':
        this.playback.update((table) => ({
          ...table,
          role: role ?? null,
          turn: seat,
          revealed: [...table.revealed, { role: role as number, seat }],
        }));
        if (seat === null) {
          ms = event['murdered'] ? 1200 : 500;
        } else {
          this.changePlayer(seat, (player) => ({
            ...player,
            roles: [...player.roles, role as number],
          }));
        }
        break;
      case 'murder':
      case 'steal':
        this.playback.update((table) => ({
          ...table,
          [event.type === 'murder' ? 'murdered' : 'robbed']: role,
        }));
        break;
      case 'robbed':
        this.changePlayer(seat, (player) => ({ ...player, gold: 0 }));
        this.changePlayer(event['by'], (player) => ({ ...player, gold: player.gold + gold }));
        break;
      case 'crowned':
        this.playback.update((table) => ({ ...table, crown: seat as number }));
        break;
      case 'tookGold':
        this.changePlayer(seat, (player) => ({ ...player, gold: player.gold + gold }));
        break;
      case 'drew':
      case 'workshop':
        this.changePlayer(seat, (player) => ({
          ...player,
          cards: player.cards + count,
          gold: player.gold - (event.type === 'workshop' ? 2 : 0),
        }));
        break;
      case 'pawned':
        this.changePlayer(seat, (player) => ({
          ...player,
          cards: player.cards - 1,
          gold: player.gold + 1,
        }));
        break;
      case 'built':
        this.changePlayer(seat, (player) => ({
          ...player,
          cards: player.cards - 1,
          gold: player.gold - priceOf(card),
          city: [...player.city, card],
        }));
        break;
      case 'destroyed':
        this.changePlayer(seat, (player) => ({
          ...player,
          gold: player.gold - priceOf(card) + 1,
        }));
        this.changePlayer(event['from'], (player) => ({
          ...player,
          city: player.city.filter((building) => building !== card),
        }));
        break;
      case 'swapped': {
        const cards = (who: unknown): number =>
          this.table().players.find((player) => player.seat === who)?.cards ?? 0;
        const [mine, theirs] = [cards(seat), cards(event['with'])];
        this.changePlayer(seat, (player) => ({ ...player, cards: theirs }));
        this.changePlayer(event['with'], (player) => ({ ...player, cards: mine }));
        break;
      }
    }
    // Wat je zelf net deed hoef je niet nog eens rustig te bekijken.
    const own =
      seat === this.mySeatNo() && !['called', 'robbed', 'roundStarted'].includes(event.type);
    if (!own) {
      await this.playback.pause(ms);
    }
  }
}
