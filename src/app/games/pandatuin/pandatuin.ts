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
import { Avatar } from '../../shared/avatar/avatar';
import { Modal } from '../../shared/modal/modal';
import { ScoreTable } from '../shared/score-table';
import { TablePlayback } from '../shared/table-playback';
import {
  ACTIONS,
  Action,
  COLORS,
  GoalKind,
  IMPROVEMENTS,
  Improvement,
  KINDS,
  POND,
  PandaPlayer,
  PandaView,
  Plot,
  PlotColor,
  Weather,
  isWet,
  parseGoal,
  spotOf,
} from './garden';
import { ArtName, GardenArt } from './garden-art';
import { GardenMap, MapTarget } from './garden-map';
import { GardenSky, Moment } from './garden-sky';
import { GoalPicture } from './goal-picture';

/** Wat er te zien is. Tijdens het afspelen loopt de view daarop voor. */
interface Table {
  readonly plots: readonly Plot[];
  readonly channels: readonly string[];
  readonly gardener: string;
  readonly panda: string;
  readonly players: readonly PandaPlayer[];
  readonly turn: number | null;
  readonly weather: Weather | null;
}

type Mode = 'gardener' | 'panda' | 'goal' | 'dig' | 'improve';

/** Wat je aan het kiezen bent; `option` is een getrokken perceel, weer, verbetering of soort opdracht. */
interface Choice {
  readonly mode: Mode | null;
  readonly spot: string | null;
  readonly option: string | null;
  /** De opdracht in je hand die je bekijkt. */
  readonly goal: string | null;
}

const NOTHING: Choice = { mode: null, spot: null, option: null, goal: null };

const EVENT_MS: Readonly<Record<string, number>> = {
  started: 900,
  turn: 1100,
  weather: 900,
  gotImprovement: 800,
  rain: 1100,
  storm: 1300,
  placed: 1200,
  tookChannel: 700,
  gardener: 1300,
  panda: 1300,
  drewGoal: 700,
  dug: 1000,
  improved: 1100,
  completed: 1800,
  lastRound: 1800,
};

const EVENT_FX: Readonly<Record<string, FxKind>> = {
  weather: 'dice',
  gotImprovement: 'pop',
  rain: 'magic',
  storm: 'boom',
  placed: 'place',
  tookChannel: 'pop',
  gardener: 'pop',
  panda: 'pop',
  drewGoal: 'card',
  dug: 'magic',
  improved: 'place',
  completed: 'coin',
  lastRound: 'go',
};

/** Wat er bij een gebeurtenis groot boven de tuin komt. */
function momentOf(event: GameEvent): Omit<Moment, 'key'> | null {
  switch (event.type) {
    case 'turn':
    case 'weather': {
      const weather = event['weather'] as Weather | null | undefined;
      return weather ? { kind: 'weather', art: weather } : null;
    }
    case 'completed':
      return {
        kind: 'goal',
        art: 'goal',
        goal: event['goal'] as string,
        points: event['points'] as number,
      };
    case 'gotImprovement':
      return { kind: 'gain', art: event['improvement'] as Improvement };
    case 'tookChannel':
      return { kind: 'gain', art: 'channel' };
    case 'drewGoal':
      return { kind: 'gain', art: 'goal' };
    default:
      return null;
  }
}

/** De tuin van Pandatuin: de kaart, de spelers, jouw opdrachten en de acties van je beurt. */
@Component({
  selector: 'dg-pandatuin',
  imports: [Avatar, GardenArt, GardenMap, GardenSky, GoalPicture, Modal, ScoreTable],
  styleUrl: './pandatuin.scss',
  template: `
    @if (state(); as state) {
      <div class="game">
        <div class="bar">
          <button type="button" class="icon-button" (click)="helpOpen.set(true)">
            <span aria-hidden="true">?</span>
            <span class="sr-only">{{ text('help') }}</span>
          </button>
          <p class="meta">
            {{
              text(state.lastRound ? 'meta.last' : 'meta', {
                goal: state.goal,
                deck: state.deck,
                channels: state.stock.channels,
              })
            }}
          </p>
        </div>

        <div class="players" role="group" [attr.aria-label]="text('players')">
          @for (player of players(); track player.seat) {
            <button
              type="button"
              class="player"
              [class.player--turn]="player.turn"
              [class.player--me]="player.me"
              [attr.aria-current]="player.turn ? 'true' : null"
              (click)="detail.set(player.seat)"
            >
              <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
              <span class="player__name" aria-hidden="true">{{ player.name }}</span>
              <span class="player__score" aria-hidden="true">
                <dg-garden-art name="goal" />{{ player.view.done.length }}/{{ state.goal }}
                <strong>{{ player.view.points }}p</strong>
              </span>
              <span class="player__food" aria-hidden="true">
                @for (food of player.eaten; track food.color) {
                  <span class="food"
                    ><span class="food__bit food__bit--{{ food.color }}"></span
                    >{{ food.count }}</span
                  >
                }
              </span>
              <span class="sr-only">{{ player.spoken }}</span>
            </button>
          }
        </div>

        @if (scores(); as scores) {
          <p class="message" aria-live="polite">{{ message() }}</p>
          <dg-score-table
            class="scores"
            [caption]="text('scores')"
            [columns]="scores.columns"
            [rows]="scores.rows"
            [seats]="seats()"
          />
        }
        <div class="map">
          <dg-garden-map
            [label]="text('map')"
            [zoomIn]="text('zoomIn')"
            [zoomOut]="text('zoomOut')"
            [plots]="table().plots"
            [channels]="table().channels"
            [gardener]="table().gardener"
            [panda]="table().panda"
            [targets]="targets()"
            [selected]="choice().spot"
            [highlight]="highlight()"
            (pick)="change({ spot: $event })"
          />
          <dg-garden-sky
            [weather]="table().weather"
            [calm]="myTurn() || !!scores()"
            [moment]="moment()"
          />
          @if (table().weather; as weather) {
            <p class="weather">
              <dg-garden-art [name]="weather" />{{ text('weather.' + weather) }}
            </p>
          }
        </div>
        <ul class="sr-only" [attr.aria-label]="text('map.list')">
          @for (line of spokenMap(); track $index) {
            <li>{{ line }}</li>
          }
        </ul>

        @if (!scores()) {
          <div #board class="board" role="group" tabindex="-1" [attr.aria-label]="text('board')">
            <div class="talk">
              <p class="message" aria-live="polite">{{ message() }}</p>
            </div>

            @if (picks(); as picks) {
              <div class="picks" role="group" [attr.aria-label]="picks.label">
                @for (option of picks.options; track option.id) {
                  <button
                    type="button"
                    class="pick {{ option.color ? 'pick--' + option.color : '' }}"
                    [class.pick--selected]="choice().option === option.id"
                    [attr.aria-pressed]="choice().option === option.id"
                    (click)="change({ option: option.id })"
                  >
                    @if (option.icon) {
                      <dg-garden-art [name]="option.icon" />
                    }
                    <span>{{ option.text }}</span>
                  </button>
                }
              </div>
            } @else if (
              myTurn() &&
              !choice().mode &&
              !choice().goal &&
              !state.turn?.need &&
              !state.options?.end
            ) {
              <div class="picks" role="group" [attr.aria-label]="text('actions')">
                @for (action of actionList; track action) {
                  <button
                    type="button"
                    class="pick pick--action"
                    [disabled]="!state.options?.actions?.includes(action)"
                    (click)="act(action)"
                  >
                    <dg-garden-art [name]="action" />
                    <span>{{ text('action.' + action) }}</span>
                  </button>
                }
              </div>
            }
            @if (buttons().length > 0) {
              <div class="buttons">
                @for (button of buttons(); track button.id) {
                  <button
                    type="button"
                    class="button"
                    [class.button--secondary]="button.secondary"
                    [disabled]="button.disabled"
                    (click)="button.run()"
                  >
                    {{ button.text }}
                  </button>
                }
              </div>
            }

            <div class="hand" role="group" [attr.aria-label]="text('hand')">
              @for (card of state.hand; track card.goal) {
                <button
                  type="button"
                  class="goal goal--{{ kindOf(card.goal) }}"
                  [class.goal--reached]="card.reached"
                  [class.goal--selected]="choice().goal === card.goal"
                  [attr.aria-pressed]="choice().goal === card.goal"
                  (click)="look(card.goal)"
                >
                  <dg-goal-picture [goal]="card.goal" />
                  <span class="goal__points" aria-hidden="true"
                    >{{ card.reached ? '✓ ' : '' }}{{ card.points }}p</span
                  >
                  <span class="sr-only"
                    >{{ goalText(card.goal) }} {{ text('goal.points', { points: card.points })
                    }}{{ card.reached ? ' ' + text('goal.reached') : '' }}</span
                  >
                </button>
              } @empty {
                <p class="hand__empty">{{ text('hand.empty') }}</p>
              }
            </div>
          </div>
        }

        <dg-modal
          [title]="detailPlayer()?.name ?? ''"
          [open]="detailPlayer() !== null"
          (closed)="detail.set(null)"
        >
          @if (detailPlayer(); as player) {
            <p>{{ player.stock }}</p>
            <ul class="done">
              @for (goal of player.view.done; track goal) {
                <li><dg-goal-picture [goal]="goal" />{{ goalText(goal) }}</li>
              } @empty {
                <li>{{ text('done.empty') }}</li>
              }
            </ul>
          }
        </dg-modal>
        <dg-modal [title]="text('help')" [open]="helpOpen()" (closed)="helpOpen.set(false)">
          <p>{{ text('help.goal', { goal: state.goal }) }}</p>
          <p>{{ text('help.turn') }}</p>
          <ul class="legend">
            @for (action of actionList; track action) {
              <li>
                <dg-garden-art [name]="action" /><span
                  ><strong>{{ text('action.' + action) }}</strong
                  >: {{ text('action.' + action + '.help') }}</span
                >
              </li>
            }
          </ul>
          <p>{{ text('help.weather') }}</p>
          <ul class="legend">
            @for (face of faces; track face) {
              <li>
                <dg-garden-art [name]="face" /><span
                  ><strong>{{ text('weather.' + face) }}</strong
                  >: {{ text('weather.' + face + '.help') }}</span
                >
              </li>
            }
          </ul>
          <p>{{ text('help.water') }}</p>
          <ul class="legend">
            @for (improvement of improvementList; track improvement) {
              <li>
                <dg-garden-art [name]="improvement" /><span
                  ><strong>{{ text('improvement.' + improvement) }}</strong
                  >: {{ text('improvement.' + improvement + '.help') }}</span
                >
              </li>
            }
          </ul>
          <p>{{ text('help.goals') }}</p>
          <p>{{ text('help.end') }}</p>
        </dg-modal>
      </div>
    }
  `,
})
export class Pandatuin {
  private readonly i18n = inject(I18n);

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
  private readonly injector = inject(Injector);

  protected readonly actionList = ACTIONS;
  protected readonly improvementList = IMPROVEMENTS;
  protected readonly faces: readonly Weather[] = [
    'sun',
    'rain',
    'wind',
    'storm',
    'clouds',
    'choice',
  ];
  protected readonly helpOpen = signal(false);
  protected readonly detail = signal<number | null>(null);

  protected readonly state = computed(() => this.view() as PandaView | undefined);
  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      plots: state?.plots ?? [],
      channels: state?.channels ?? [],
      gardener: state?.gardener ?? POND,
      panda: state?.panda ?? POND,
      players: state?.players ?? [],
      turn: state?.turn?.seat ?? null,
      weather: state?.turn?.weather ?? null,
    };
  });
  private readonly announcement = signal('');
  /** De plek waar net iets gebeurde. */
  protected readonly highlight = signal<string | null>(null);
  protected readonly moment = signal<Moment | null>(null);
  private readonly fx = inject(Fx);
  private moments = 0;
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    () => {
      this.announcement.set('');
      this.highlight.set(null);
      this.moment.set(null);
    },
  );
  protected readonly table = this.playback.table;

  protected readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  private readonly options = computed(() =>
    this.myTurn() ? (this.state()?.options ?? null) : null,
  );
  private readonly me = computed(() =>
    this.state()?.players.find((player) => player.seat === this.mySeatNo()),
  );

  /** Je keuze blijft staan zolang jouw mogelijkheden en opdrachten niet veranderen. */
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([state?.turn, state?.options, state?.hand]);
  });
  protected readonly choice = linkedSignal<string, Choice>({
    source: this.position,
    computation: () => NOTHING,
  });

  protected readonly players = computed(() => {
    const table = this.table();
    return table.players.map((view) => ({
      seat: view.seat,
      view,
      name: this.nameOf(view.seat),
      bot: this.seats().find((seat) => seat.seatNo === view.seat)?.kind === 'bot',
      me: view.seat === this.mySeatNo(),
      turn: table.turn === view.seat,
      eaten: COLORS.map((color) => ({ color, count: view.eaten[color] })),
      spoken: [
        this.text('player.spoken', {
          name: this.nameOf(view.seat),
          done: view.done.length,
          points: view.points,
          green: view.eaten.green,
          yellow: view.eaten.yellow,
          pink: view.eaten.pink,
        }),
        ...(table.turn === view.seat ? [this.text('player.turn')] : []),
      ].join(', '),
    }));
  });
  protected readonly detailPlayer = computed(() => {
    const player = this.players().find((entry) => entry.seat === this.detail());
    return player
      ? {
          ...player,
          stock: this.text('player.stock', {
            goals: player.view.goals,
            channels: player.view.channels,
            watershed: player.view.improvements.watershed,
            fertilizer: player.view.improvements.fertilizer,
            enclosure: player.view.improvements.enclosure,
          }),
        }
      : null;
  });

  protected readonly scores = computed(() => {
    const result = this.state()?.result;
    if (!result || this.playback.playing()) {
      return null;
    }
    const keys = [...KINDS, 'bonus'] as const;
    return {
      columns: keys.map((key) => this.text(`scores.${key}`)),
      rows: [...result.scores]
        .sort((a, b) => b.panda - a.panda)
        .map((score) => ({
          seat: score.seat,
          total: score.total,
          cells: keys.map((key) => score[key]),
        })),
    };
  });

  /** Waar je een plek voor kiest: een keuze die nu moet, of de actie die je aantikte. */
  private readonly aim = computed(() => {
    const need = this.state()?.turn?.need;
    return need === 'rain' || need === 'storm' || need === 'place'
      ? need
      : need
        ? null
        : this.choice().mode;
  });
  protected readonly targets = computed<readonly MapTarget[]>(() => {
    const options = this.options();
    const aim = this.aim();
    if (!options || !aim || aim === 'goal') {
      return [];
    }
    const ids = {
      rain: options.rain,
      storm: options.storm,
      place: options.spots,
      gardener: options.gardener,
      panda: options.panda,
      dig: options.edges,
      improve: options.improve,
    }[aim];
    return ids.map((id) => ({ id, label: this.place(id) }));
  });

  /** Keuzes naast de kaart: weer, verbetering, getrokken perceel of soort opdracht. */
  protected readonly picks = computed(() => {
    const state = this.state();
    const options = this.options();
    if (!state || !options) {
      return null;
    }
    const need = state.turn?.need;
    const improvement = (id: Improvement, count: number) => ({
      id,
      icon: id as ArtName,
      color: null as PlotColor | null,
      text: `${this.text(`improvement.${id}`)} (${count})`,
    });
    if (need === 'choice') {
      return {
        label: this.text('choose.choice'),
        options: options.weather.map((id) => ({
          id,
          icon: id,
          color: null,
          text: this.text(`weather.${id}`),
        })),
      };
    }
    if (need === 'clouds') {
      return {
        label: this.text('choose.clouds'),
        options: IMPROVEMENTS.filter((id) => state.stock.improvements[id] > 0).map((id) =>
          improvement(id, state.stock.improvements[id]),
        ),
      };
    }
    if (need === 'place') {
      return {
        label: this.text('drawn'),
        options: options.drawn.map((plot, index) => ({
          id: String(index),
          icon: plot.improvement as ArtName | null,
          color: plot.color,
          text: this.plotText(plot.color, plot.improvement),
        })),
      };
    }
    if (this.choice().mode === 'goal') {
      return {
        label: this.text('choose.goal'),
        options: KINDS.filter((id) => state.stock.goals[id] > 0).map((id) => ({
          id,
          icon: ({ plots: 'plots', garden: 'gardener', panda: 'panda' } as const)[id],
          color: null,
          text: `${this.text(`kind.${id}`)} (${state.stock.goals[id]})`,
        })),
      };
    }
    if (this.choice().mode === 'improve') {
      const mine = this.me()?.improvements;
      return {
        label: this.text('choose.improve'),
        options: IMPROVEMENTS.filter((id) => (mine?.[id] ?? 0) > 0).map((id) =>
          improvement(id, mine?.[id] ?? 0),
        ),
      };
    }
    return null;
  });

  /** De knoppen onder de keuzes: bevestigen, terug, en wat je los van je acties mag. */
  protected readonly buttons = computed(() => {
    const state = this.state();
    const options = this.options();
    const choice = this.choice();
    if (!state || !options) {
      return [];
    }
    const need = state.turn?.need;
    const button = (id: string, text: string, run: () => void, disabled = false) => ({
      id,
      text,
      run,
      disabled,
      secondary: !['confirm', 'complete', 'endTurn'].includes(id),
    });
    const back = button('back', this.text('back'), () => this.open(null));
    const confirm = (key: string, move: object | null) =>
      button('confirm', this.text(key), () => void this.send(move), move === null);
    const { spot, option } = choice;
    const card = state.hand.find((entry) => entry.goal === choice.goal);
    const complete = card?.reached
      ? [
          button(
            'complete',
            this.text('complete', { points: card.points }),
            () => void this.send({ type: 'complete', goal: card.goal }),
          ),
        ]
      : [];
    if (need === 'choice') {
      return [
        confirm('confirm.choice', option ? { type: 'choice', weather: option } : null),
        ...complete,
      ];
    }
    if (need === 'clouds') {
      return [
        confirm('confirm.clouds', option ? { type: 'clouds', improvement: option } : null),
        ...complete,
      ];
    }
    if (need === 'place') {
      return [
        confirm(
          'confirm.place',
          option && spot ? { type: 'place', plot: Number(option), to: spot } : null,
        ),
        ...complete,
      ];
    }
    if (need) {
      return [confirm(`confirm.${need}`, spot ? { type: need, to: spot } : null), ...complete];
    }
    switch (choice.mode) {
      case 'goal':
        return [confirm('confirm.goal', option ? { type: 'goal', kind: option } : null), back];
      case 'improve':
        return [
          confirm(
            'confirm.improve',
            option && spot ? { type: 'improve', improvement: option, to: spot } : null,
          ),
          back,
        ];
      case 'gardener':
      case 'panda':
      case 'dig':
        return [
          confirm(`confirm.${choice.mode}`, spot ? { type: choice.mode, to: spot } : null),
          back,
        ];
    }
    if (card) {
      return [...complete, back];
    }
    const mine = this.me();
    return [
      ...(options.edges.length
        ? [button('dig', this.text('dig', { count: mine?.channels ?? 0 }), () => this.open('dig'))]
        : []),
      ...(options.improve.length
        ? [button('improve', this.text('improve'), () => this.open('improve'))]
        : []),
      ...(options.end
        ? [button('endTurn', this.text('endTurn'), () => void this.send({ type: 'endTurn' }))]
        : []),
    ];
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
    const { goal, mode } = this.choice();
    if (goal) {
      const card = state.hand.find((entry) => entry.goal === goal);
      return `${this.goalText(goal)}${card?.reached ? ` ${this.text('goal.reached')}` : ''}`;
    }
    const turn = state.turn;
    if (!turn || !this.activeSeats().includes(this.mySeatNo())) {
      return this.text('waiting', { name: this.nameOf(turn?.seat ?? -1) });
    }
    if (turn.need || mode) {
      return this.text(`choose.${turn.need ?? mode}`);
    }
    if (state.options?.end) {
      return this.text('turn.done');
    }
    return this.text(turn.weather === 'wind' ? 'turn.wind' : 'turn', { count: turn.left });
  });

  /** De hele kaart in woorden, voor schermlezers. */
  protected readonly spokenMap = computed(() => {
    const { plots, channels, gardener, panda } = this.table();
    const here = (at: string): string =>
      [
        ...(gardener === at ? [this.text('figure.gardener')] : []),
        ...(panda === at ? [this.text('figure.panda')] : []),
      ]
        .map((name) => `, ${name}`)
        .join('');
    const position = (at: string): number => spotOf(at)[1] * 100 + spotOf(at)[0];
    return [
      `${this.text('pond')}${here(POND)}`,
      ...[...plots]
        .sort((a, b) => position(a.at) - position(b.at))
        .map(
          (plot) =>
            `${this.place(plot.at)}, ${this.text(isWet(plot, channels) ? 'wet' : 'dry')}${here(plot.at)}`,
        ),
      ...channels.map((channel) => {
        const [a, b] = channel.split('|').map((at) => this.where(at));
        return this.text('channel', { a, b });
      }),
    ];
  });

  protected text(key: string, params: Record<string, string | number> = {}): string {
    return this.i18n.t(`game.pandatuin.${key}` as TranslationKey, params);
  }

  protected kindOf(goal: string): GoalKind {
    return parseGoal(goal).kind;
  }

  protected goalText(name: string): string {
    const goal = parseGoal(name);
    if (goal.kind === 'plots') {
      const [first, , last] = goal.cells;
      if (first.color !== last.color) {
        return this.text('goal.plots.two', {
          a: this.text(`color.${first.color}`),
          b: this.text(`color.${last.color}`),
        });
      }
      return this.text(`goal.plots.${goal.shape}`, { color: this.text(`color.${first.color}`) });
    }
    if (goal.kind === 'garden') {
      return goal.count > 1
        ? this.text('goal.garden.many', {
            count: goal.count,
            color: this.text(`color.${goal.color}`),
          })
        : this.text(`goal.garden.${goal.improvement === 'none' ? 'none' : 'with'}`, {
            color: this.text(`color.${goal.color}`),
            improvement:
              goal.improvement === 'none' ? '' : this.text(`improvement.${goal.improvement}`),
          });
    }
    return goal.eats.length === 3
      ? this.text('goal.panda.all')
      : this.text('goal.panda', { color: this.text(`color.${goal.eats[0]}`) });
  }

  protected change(change: Partial<Choice>): void {
    this.choice.update((choice) => ({ ...choice, ...change }));
  }

  protected look(goal: string): void {
    // Midden in een keuze blijft die keuze staan; de opdracht lees je er even bij.
    this.change({ goal: this.choice().goal === goal ? null : goal });
  }

  protected act(action: Action): void {
    if (action === 'plots' || action === 'channel') {
      void this.send({ type: action });
    } else {
      this.open(action);
    }
  }

  private open(mode: Mode | null): void {
    const improvements = this.me()?.improvements;
    const only = IMPROVEMENTS.filter((id) => (improvements?.[id] ?? 0) > 0);
    this.choice.set({
      ...NOTHING,
      mode,
      // Heb je maar een soort verbetering, dan staat die al klaar.
      option: mode === 'improve' && only.length === 1 ? only[0] : null,
    });
    this.keepFocus();
  }

  private async send(move: object | null): Promise<void> {
    if (!move || !this.myTurn()) {
      return;
    }
    await this.submit()(move);
    this.keepFocus();
  }

  /** Verdwijnt de knop waar je op stond, dan gaat de focus naar de knoppen onder de kaart. */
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

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  private plotText(color: PlotColor, improvement: Improvement | null): string {
    const plot = this.text(`color.${color}`);
    return improvement ? `${plot}, ${this.text(`improvement.${improvement}`)}` : plot;
  }

  /** Een plek in woorden: rij en plaats ten opzichte van de vijver, en wat er ligt. */
  private place(id: string): string {
    if (id.includes('|')) {
      const [a, b] = id.split('|').map((at) => this.place(at));
      return this.text('between', { a, b });
    }
    if (id === POND) {
      return this.text('pond');
    }
    const where = this.where(id);
    const plot = this.table().plots.find((entry) => entry.at === id);
    return plot
      ? this.text('plot', {
          plot: this.plotText(plot.color, plot.improvement),
          bamboo: plot.bamboo,
          where,
        })
      : this.text('empty', { where });
  }

  /** Rij en plaats ten opzichte van de vijver. */
  private where(at: string): string {
    const [q, r] = spotOf(at);
    // Halve stappen: elke rij is een half perceel opgeschoven.
    const across = q + r / 2;
    return [
      ...(r ? [this.text(r < 0 ? 'where.up' : 'where.down', { count: Math.abs(r) })] : []),
      ...(across
        ? [
            this.text(across < 0 ? 'where.left' : 'where.right', {
              count: String(Math.abs(across)).replace('.', this.text('decimal')),
            }),
          ]
        : []),
    ].join(', ');
  }

  private playEvent(event: GameEvent): Promise<void> {
    if (event.type === 'ended') {
      return Promise.resolve();
    }
    const seat = event['seat'] as number;
    const to = event['to'] as string | undefined;
    const ate = event['ate'] as PlotColor | null | undefined;
    const improvement = event['improvement'] as Improvement | null | undefined;
    const goal = event['goal'] as string | undefined;
    const weather = (event['weather'] as Weather | null | undefined) ?? null;
    const heights = (event['heights'] ?? []) as readonly { at: string; bamboo: number }[];
    const isPanda = event.type === 'panda' || event.type === 'storm';
    this.highlight.set(to ?? null);
    const moment = momentOf(event);
    this.moment.set(moment && { ...moment, key: ++this.moments });
    const sound = EVENT_FX[event.type];
    if (sound) {
      this.fx.play(sound);
    }
    this.playback.update((table) => {
      const plots =
        event.type === 'placed'
          ? [
              ...table.plots,
              {
                at: to as string,
                color: event['color'] as PlotColor,
                bamboo: 0,
                improvement: improvement ?? null,
              },
            ]
          : table.plots;
      return {
        ...table,
        turn: seat,
        weather: event.type === 'turn' || event.type === 'weather' ? weather : table.weather,
        plots: plots.map((plot) => ({
          ...plot,
          improvement:
            event.type === 'improved' && plot.at === to ? (improvement ?? null) : plot.improvement,
          bamboo: heights.find((height) => height.at === plot.at)?.bamboo ?? plot.bamboo,
        })),
        channels: event.type === 'dug' ? [...table.channels, to as string] : table.channels,
        gardener: event.type === 'gardener' ? (to as string) : table.gardener,
        panda: isPanda ? (to as string) : table.panda,
        players: table.players.map((player) =>
          player.seat === seat ? this.playedPlayer(player, event) : player,
        ),
      };
    });

    let key = event.type;
    if (event.type === 'turn') {
      key = weather ? 'turn' : 'turn.first';
    } else if (isPanda) {
      key = `${event.type}.${ate ? 'ate' : 'nothing'}`;
    }
    this.announcement.set(
      this.text(`event.${key}`, {
        name: this.nameOf(seat),
        weather: weather ? this.text(`weather.${weather}`) : '',
        color: ate
          ? this.text(`color.${ate}`)
          : event.type === 'placed'
            ? this.plotText(event['color'] as PlotColor, improvement ?? null)
            : '',
        improvement: improvement ? this.text(`improvement.${improvement}`) : '',
        kind: event['kind'] ? this.text(`kind.${event['kind'] as GoalKind}`) : '',
        goal: goal ? this.goalText(goal) : '',
        points: (event['points'] as number | undefined) ?? 0,
        count: heights.length,
      }),
    );
    // Wat je zelf net deed hoef je niet nog eens rustig te bekijken; het weer en het einde wel.
    const own =
      seat === this.mySeatNo() && !['turn', 'lastRound', 'completed'].includes(event.type);
    return own ? Promise.resolve() : this.playback.pause(EVENT_MS[event.type] ?? 800);
  }

  /** Wat een gebeurtenis verandert aan de speler die aan de beurt is. */
  private playedPlayer(player: PandaPlayer, event: GameEvent): PandaPlayer {
    const improvement = event['improvement'] as Improvement;
    const stock = (change: number): PandaPlayer => ({
      ...player,
      improvements: {
        ...player.improvements,
        [improvement]: player.improvements[improvement] + change,
      },
    });
    switch (event.type) {
      case 'gotImprovement':
        return stock(1);
      case 'improved':
        return stock(-1);
      case 'tookChannel':
        return { ...player, channels: player.channels + 1 };
      case 'dug':
        return { ...player, channels: player.channels - 1 };
      case 'drewGoal':
        return { ...player, goals: player.goals + 1 };
      case 'panda':
      case 'storm': {
        const ate = event['ate'] as PlotColor | null;
        return ate
          ? { ...player, eaten: { ...player.eaten, [ate]: player.eaten[ate] + 1 } }
          : player;
      }
      case 'completed': {
        const goal = event['goal'] as string;
        const parsed = parseGoal(goal);
        const eaten = { ...player.eaten };
        for (const color of parsed.kind === 'panda' ? parsed.eats : []) {
          eaten[color]--;
        }
        return {
          ...player,
          eaten,
          goals: player.goals - 1,
          done: [...player.done, goal],
          points: player.points + (event['points'] as number),
        };
      }
      default:
        return player;
    }
  }
}
