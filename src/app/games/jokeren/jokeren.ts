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
import { CanastaStack } from '../canasta/canasta-stack';
import { CardBackFan } from '../cards/card-back-fan';
import { CardFan, FanCard } from '../cards/card-fan';
import { CardFlights, Flight } from '../cards/card-flights';
import { cardLabel } from '../cards/card-label';
import { OpenHands } from '../cards/open-hands';
import { PlayingCard } from '../cards/playing-card';
import { RoundEnd } from '../shared/round-end';
import { RoundNav } from '../shared/round-nav';
import { RoundScore, RoundSummary } from '../shared/round-summary';
import { TablePlayback } from '../shared/table-playback';
import { JokerenMeld } from './jokeren-meld';
import {
  JOKER,
  LaidMeld,
  Meld,
  Requirement,
  addTo,
  canSwap,
  makeMeld,
  pointsOf,
  progressOf,
  sortHand,
  without,
} from './jokeren-rules';

interface PlayerView {
  readonly seat: number;
  readonly cards: number;
  readonly opened: boolean;
  readonly total: number;
}

/** De kijk op het spel, zoals `Jokeren::view()` op de server hem geeft. */
export interface JokerenView {
  readonly round: number;
  readonly phase: 'draw' | 'play' | 'over';
  readonly settings: {
    readonly opening: string;
    readonly pile: 'free' | 'opened';
    readonly swap: 'on' | 'off';
    readonly goOut: 'discard' | 'free';
    readonly penalty: 'points' | 'points50' | 'cards';
    readonly double: 'on' | 'off';
    readonly end: string;
  };
  /** Wat er deze ronde nodig is om op tafel te komen. */
  readonly requirement: Requirement;
  readonly turnSeat: number | null;
  readonly stock: number;
  readonly pile: { readonly top: string | null; readonly count: number };
  readonly players: readonly PlayerView[];
  readonly melds: readonly LaidMeld[];
  readonly hand: readonly string[];
  readonly mayTake: boolean;
  /** De kaart die je deze beurt van de stapel pakte; die gaat niet meteen weer terug. */
  readonly taken: string | null;
}

interface Table {
  readonly round: number;
  readonly seat: number | null;
  readonly stock: number;
  readonly top: string | null;
  readonly pile: number;
  readonly players: readonly PlayerView[];
  readonly melds: readonly LaidMeld[];
  readonly hand: readonly string[];
}

interface Summary {
  readonly round: number;
  readonly out: number | null;
  readonly double: boolean;
  readonly scores: readonly (RoundScore & {
    /** Wat deze speler nog in zijn hand had. */
    readonly cards: readonly string[];
  })[];
}

type Refusal = 'invalid' | 'keepOne' | 'locked' | null;

/** Zo lang is een zet te volgen; na een zichtbare vlucht is minder nodig. */
const EVENT_MS: Readonly<Record<string, readonly [still: number, flown: number]>> = {
  dealt: [900, 900],
  reshuffled: [1400, 1400],
  drew: [700, 150],
  tookPile: [1100, 400],
  melded: [1700, 900],
  added: [1300, 600],
  swapped: [1600, 900],
  discarded: [1000, 350],
};
const SOUNDS: Readonly<Record<string, FxKind>> = {
  dealt: 'card',
  reshuffled: 'card',
  drew: 'card',
  tookPile: 'card',
  melded: 'place',
  added: 'place',
  swapped: 'magic',
  discarded: 'card',
};
/** Je eigen zet ken je al. */
const OWN_PACE = 0.4;
const SORT_KEY = 'dg.jokeren.sort';

/**
 * De tafel van Jokeren: de anderen bovenaan, de combinaties van iedereen in het midden naast stok en
 * stapel, en je hand als waaier onderaan. Zolang je nog niet op tafel ligt, leg je combinaties klaar tot
 * ze samen genoeg zijn.
 */
@Component({
  selector: 'dg-jokeren',
  imports: [
    Avatar,
    CanastaStack,
    CardBackFan,
    CardFan,
    CardFlights,
    FanCard,
    JokerenMeld,
    Modal,
    OpenHands,
    PlayingCard,
    RoundNav,
    RoundSummary,
  ],
  styleUrl: './jokeren.scss',
  template: `
    @if (state(); as state) {
      <div class="jokeren" [class.jokeren--summary]="points()">
        <dg-card-flights />
        <div class="bar">
          <button type="button" class="bar__help" (click)="helpOpen.set(true)">
            <span aria-hidden="true">?</span>
            <span class="sr-only">{{ i18n.t('game.jokeren.help') }}</span>
          </button>
          <p class="meta">{{ metaText() }}</p>
        </div>

        @if (points(); as summary) {
          <p class="message" aria-live="polite">{{ summaryText() }}</p>
          <dg-round-summary
            [caption]="i18n.t('game.jokeren.roundDone', { round: summary.round })"
            [scores]="summary.scores"
            [seats]="seats()"
          />
        } @else {
          <ul
            class="players"
            [class.players--many]="players().length > 4"
            [attr.aria-label]="i18n.t('game.jokeren.players')"
          >
            @for (player of players(); track player.seat) {
              <li
                class="player"
                [class.player--turn]="player.turn"
                [attr.aria-current]="player.turn ? 'true' : null"
              >
                <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                <span class="player__name">{{ player.name }}</span>
                @if (player.mine) {
                  <span class="player__cards" aria-hidden="true"></span>
                } @else {
                  <dg-card-back-fan
                    [attr.data-spot]="'seat-' + player.seat"
                    [count]="player.cards"
                  />
                }
                <span class="player__total">
                  {{ i18n.t('game.jokeren.total', { total: player.total }) }}
                </span>
                @if (player.opened) {
                  <span class="player__open">
                    <span aria-hidden="true">✓</span>
                    <span class="sr-only">{{ i18n.t('game.jokeren.opened') }}</span>
                  </span>
                }
              </li>
            }
          </ul>

          <div
            #board
            class="table"
            role="group"
            tabindex="-1"
            [attr.aria-label]="i18n.t('game.jokeren.table')"
          >
            <div
              class="melds"
              role="group"
              tabindex="0"
              [attr.aria-label]="i18n.t('game.jokeren.melds')"
            >
              @for (meld of melds(); track meld.id) {
                <button
                  type="button"
                  class="meld"
                  [class.meld--target]="meld.target"
                  [class.meld--fresh]="meld.fresh"
                  [attr.data-spot]="'meld-' + meld.id"
                  [style.visibility]="arriving().has(meld.id) ? 'hidden' : null"
                  [disabled]="!meld.target"
                  (click)="use(meld.id)"
                >
                  <span class="sr-only">{{ meld.label }}</span>
                  <dg-jokeren-meld [meld]="meld" />
                  <span class="meld__owner" aria-hidden="true">{{ meld.owner }}</span>
                  @if (meld.target) {
                    <span class="meld__do">{{ meld.action }}</span>
                  }
                </button>
              } @empty {
                @if (!staged().length) {
                  <p class="melds__empty">{{ i18n.t('game.jokeren.noMelds') }}</p>
                }
              }
              @for (meld of stagedMelds(); track $index) {
                <span class="meld meld--staged">
                  <span class="sr-only">{{ meld.label }}</span>
                  <dg-jokeren-meld [meld]="meld.meld" />
                  <span class="meld__owner" aria-hidden="true">
                    {{ i18n.t('game.jokeren.staged', { points: meld.points }) }}
                  </span>
                </span>
              }
            </div>
            <div class="stacks">
              <button
                type="button"
                class="stack"
                [disabled]="!canDraw()"
                [class.stack--ready]="canDraw()"
                (click)="send({ type: 'draw' })"
              >
                <dg-canasta-stack
                  kind="stock"
                  [filled]="table().stock > 0"
                  [label]="i18n.t('game.jokeren.stock', { count: table().stock })"
                  [active]="activeStack() === 'stock'"
                />
              </button>
              <button
                type="button"
                class="stack"
                [disabled]="!canTake()"
                [class.stack--ready]="canTake()"
                (click)="send({ type: 'takePile' })"
              >
                <dg-canasta-stack
                  kind="pile"
                  [top]="table().top"
                  [label]="i18n.t('game.jokeren.pile', { count: table().pile })"
                  [active]="activeStack() === 'pile'"
                />
              </button>
            </div>
            @if (announcement()) {
              <p class="act" aria-hidden="true">{{ announcement() }}</p>
            }
          </div>

          @if (summary(); as summary) {
            <dg-open-hands
              [hands]="summary.scores"
              [seats]="seats()"
              [out]="summary.out"
              [headline]="summaryText()"
            />
          } @else {
            <div class="foot">
              @if (need(); as need) {
                <p class="need" [class.need--enough]="need.enough">
                  {{ need.text }}
                  <span class="need__bar" [style.inline-size.%]="need.part"></span>
                </p>
              }
              <p class="message" aria-live="polite">{{ message() }}</p>
              <div class="actions">
                @if (canDraw()) {
                  <button type="button" class="button" (click)="send({ type: 'draw' })">
                    {{ i18n.t('game.jokeren.draw') }}
                  </button>
                  <button
                    type="button"
                    class="button button--secondary"
                    [disabled]="!canTake()"
                    (click)="send({ type: 'takePile' })"
                  >
                    {{ i18n.t('game.jokeren.take') }}
                  </button>
                } @else if (canPlay()) {
                  <button type="button" class="button" [disabled]="!chosenMeld()" (click)="lay()">
                    {{ i18n.t(completes() ? 'game.jokeren.meld' : 'game.jokeren.stage') }}
                  </button>
                  <button
                    type="button"
                    class="button button--secondary"
                    [disabled]="discardCard() === null"
                    (click)="discard()"
                  >
                    {{
                      i18n.t(
                        state.hand.length === 1 ? 'game.jokeren.goOut' : 'game.jokeren.discard'
                      )
                    }}
                  </button>
                  @if (staged().length) {
                    <button type="button" class="button button--secondary" (click)="staged.set([])">
                      {{ i18n.t('game.jokeren.unstage') }}
                    </button>
                  }
                }
                <button type="button" class="sort" (click)="toggleSort()">
                  {{
                    i18n.t(sort() === 'suit' ? 'game.jokeren.sortRank' : 'game.jokeren.sortSuit')
                  }}
                </button>
              </div>
            </div>

            <div
              class="hand"
              data-spot="hand"
              role="group"
              [attr.aria-label]="i18n.t('game.jokeren.hand')"
            >
              <dg-card-fan [count]="hand().length">
                @for (item of hand(); track item.id) {
                  <button
                    type="button"
                    [dgFanCard]="$index"
                    [attr.data-card]="item.card"
                    [class.card--new]="item.fresh"
                    [lifted]="item.selected"
                    [disabled]="!canPlay()"
                    [attr.aria-pressed]="item.selected"
                    (click)="choose(item.id)"
                  >
                    <span class="sr-only"
                      >{{ item.label }}{{ item.fresh ? i18n.t('game.jokeren.new') : '' }}</span
                    >
                    <dg-card aria-hidden="true" [card]="item.card" />
                  </button>
                }
              </dg-card-fan>
            </div>
          }
        }
        @if (summary()) {
          <dg-round-nav
            [cards]="end.cards()"
            [next]="end.next()"
            (toggled)="end.toggle()"
            (proceed)="end.proceed()"
          />
        }

        <dg-modal
          [title]="i18n.t('game.jokeren.help')"
          [open]="helpOpen()"
          (closed)="helpOpen.set(false)"
        >
          @for (line of helpLines(); track line) {
            <p>{{ i18n.t(line) }}</p>
          }
        </dg-modal>
      </div>
    }
  `,
})
export class Jokeren {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);
  private readonly injector = inject(Injector);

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

  protected readonly state = computed(() => this.view() as JokerenView | undefined);
  protected readonly helpOpen = signal(false);
  protected readonly announcement = signal('');
  private readonly acting = signal<string | null>(null);
  /** Combinaties waarvan de kaarten nog onderweg zijn, en die net veranderd zijn. */
  protected readonly arriving = signal<ReadonlySet<number>>(new Set());
  private readonly changed = signal<ReadonlySet<number>>(new Set());

  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      round: state?.round ?? 0,
      seat: state?.turnSeat ?? null,
      stock: state?.stock ?? 0,
      top: state?.pile.top ?? null,
      pile: state?.pile.count ?? 0,
      players: state?.players ?? [],
      melds: state?.melds ?? [],
      hand: state?.hand ?? [],
    };
  });
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    () => {
      this.announcement.set('');
      this.acting.set(null);
      this.changed.set(new Set());
    },
    (event) => this.textOf(event),
  );
  protected readonly table = this.playback.table;

  /** Eerst ieders kaarten, dan de telling, tot je op "Volgende ronde" drukt. */
  protected readonly end = new RoundEnd<Summary>();
  protected readonly summary = computed<Summary | null>(() => {
    const round = this.end.round();
    if (round) {
      return round;
    }
    if (this.playback.playing() || this.state()?.phase !== 'over') {
      return null;
    }
    const last = [...this.events()].reverse().find((event) => event.type === 'roundEnded');
    return last ? (last as unknown as Summary) : null;
  });
  /** De telling, als die in beeld is in plaats van de kaarten. */
  protected readonly points = computed(() => (this.end.cards() ? null : this.summary()));

  private readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  protected readonly canDraw = computed(() => this.myTurn() && this.state()?.phase === 'draw');
  protected readonly canTake = computed(() => this.canDraw() && this.state()?.mayTake === true);
  protected readonly canPlay = computed(() => this.myTurn() && this.state()?.phase === 'play');
  private readonly opened = computed(
    () => this.state()?.players.find((player) => player.seat === this.mySeatNo())?.opened ?? false,
  );

  // Je keuze blijft staan zolang jouw kaarten en de fase niet veranderen.
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([state?.round, state?.phase, state?.turnSeat, state?.hand]);
  });
  private readonly selection = linkedSignal<string, ReadonlySet<string>>({
    source: this.position,
    computation: () => new Set(),
  });
  /** Klaargelegde combinaties: nog niet verstuurd, want samen nog niet genoeg. */
  protected readonly staged = linkedSignal<string, readonly Meld[]>({
    source: this.position,
    computation: () => [],
  });
  protected readonly stagedMelds = computed(() =>
    this.staged().map((meld) => ({
      meld,
      points: pointsOf(meld),
      label: this.meldLabel(meld),
    })),
  );

  protected readonly sort = signal<'suit' | 'rank'>(readSort());
  /** De kaart die je deze beurt pakte, om hem in je hand terug te vinden. */
  private readonly fresh = signal<string | null>(null);

  protected readonly hand = computed(() => {
    const rest = without(
      this.table().hand,
      this.staged().flatMap((meld) => meld.cards),
    );
    const seen = new Map<string, number>();
    return sortHand(rest, this.sort()).map((card) => {
      const copy = seen.get(card) ?? 0;
      seen.set(card, copy + 1);
      const id = `${card}-${copy}`;
      return {
        id,
        card,
        selected: this.selection().has(id),
        fresh: copy === 0 && this.fresh() === card,
        label: cardLabel(this.i18n, card),
      };
    });
  });
  private readonly chosen = computed(() =>
    this.hand()
      .filter((item) => item.selected)
      .map((item) => item.card),
  );

  private readonly attempt = computed<{ meld: Meld | null; refusal: Refusal }>(() => {
    const chosen = this.chosen();
    if (chosen.length < 2) {
      return { meld: null, refusal: null };
    }
    const meld = makeMeld(chosen);
    if (!meld) {
      return { meld, refusal: chosen.length > 2 && !this.hasTarget() ? 'invalid' : null };
    }
    return this.keepsOne(chosen.length)
      ? { meld, refusal: null }
      : { meld: null, refusal: 'keepOne' };
  });
  protected readonly chosenMeld = computed(() => this.attempt().meld);

  /** Wordt dit echt neergelegd, of alleen klaargelegd? */
  protected readonly completes = computed(() => {
    const meld = this.chosenMeld();
    return (
      this.opened() ||
      this.progress([...this.staged(), ...(meld ? [meld] : [])], meld?.cards.length ?? 0).enough
    );
  });

  private readonly locked = computed(() => {
    const state = this.state();
    const [card, ...more] = this.chosen();
    return (
      !!card &&
      more.length === 0 &&
      state?.taken === card &&
      state.hand.length > 1 &&
      state.hand.filter((other) => other === card).length === 1
    );
  });
  protected readonly discardCard = computed(() => {
    const [card, ...more] = this.chosen();
    return card && more.length === 0 && !this.locked() ? card : null;
  });

  /** Wat je nog mist om op tafel te komen, of null als je er al ligt. */
  protected readonly need = computed(() => {
    const state = this.state();
    if (!state || this.opened() || state.phase === 'over') {
      return null;
    }
    const meld = this.chosenMeld();
    const melds = [...this.staged(), ...(meld ? [meld] : [])];
    const { have, need, enough } = this.progress(melds, meld?.cards.length ?? 0);
    return {
      enough,
      part: Math.min(100, (have / need) * 100),
      text:
        this.i18n.t(`game.jokeren.goal.${state.requirement}`) +
        (melds.length && need > 1 ? ` (${have}/${need})` : ''),
    };
  });

  protected readonly players = computed(() => {
    const { players, seat } = this.table();
    const me = players.findIndex((player) => player.seat === this.mySeatNo());
    // Vanaf jou gezien op volgorde van beurt, en jijzelf als laatste.
    return [...players.slice(me + 1), ...players.slice(0, me + 1)].map((player) => ({
      ...player,
      mine: player.seat === this.mySeatNo(),
      turn: player.seat === seat,
      name: this.nameOf(player.seat),
      bot: this.seats().find((other) => other.seatNo === player.seat)?.kind === 'bot',
    }));
  });

  protected readonly melds = computed(() => {
    const chosen = this.chosen();
    const active = this.canPlay() && this.opened() && chosen.length > 0;
    return this.table().melds.map((meld) => {
      const swap = active && this.mayExchange(meld);
      const add = active && addTo(meld, chosen) !== null && this.keepsOne(chosen.length);
      const action = this.i18n.t(swap ? 'game.jokeren.swapHere' : 'game.jokeren.addHere');
      return {
        ...meld,
        target: swap || add,
        action,
        fresh: this.changed().has(meld.id),
        owner: this.nameOf(meld.seat),
        label: [this.nameOf(meld.seat), this.meldLabel(meld), swap || add ? action : '']
          .filter(Boolean)
          .join(', '),
      };
    });
  });
  private readonly hasTarget = computed(() => this.melds().some((meld) => meld.target));

  protected readonly activeStack = computed(() => {
    const type = this.acting() ?? '';
    return ['drew', 'reshuffled'].includes(type)
      ? 'stock'
      : ['tookPile', 'discarded'].includes(type)
        ? 'pile'
        : null;
  });

  protected readonly metaText = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    const { end } = state.settings;
    const round = this.table().round;
    return end.startsWith('rounds')
      ? this.i18n.t('game.jokeren.metaRounds', { round, rounds: end.slice(6) })
      : this.i18n.t('game.jokeren.metaPoints', { round, points: end.slice(6) });
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.playback.playing()) {
      return this.announcement();
    }
    if (!state || state.turnSeat === null) {
      return '';
    }
    if (!this.activeSeats().includes(this.mySeatNo())) {
      return this.i18n.t('stage.turnOf', { name: this.nameOf(state.turnSeat) });
    }
    if (state.phase === 'draw') {
      return this.i18n.t(state.mayTake ? 'game.jokeren.turn.draw' : 'game.jokeren.turn.drawStock');
    }
    const { refusal } = this.attempt();
    if (refusal || this.locked()) {
      return this.i18n.t(`game.jokeren.refused.${refusal ?? 'locked'}`);
    }
    if (this.hasTarget()) {
      return this.i18n.t('game.jokeren.turn.target');
    }
    if (this.chosenMeld()) {
      return this.i18n.t(this.completes() ? 'game.jokeren.turn.ready' : 'game.jokeren.turn.stage');
    }
    return this.i18n.t(
      this.opened()
        ? 'game.jokeren.turn.opened'
        : this.staged().length
          ? 'game.jokeren.turn.staged'
          : 'game.jokeren.turn.play',
    );
  });

  protected readonly summaryText = computed(() => {
    const summary = this.summary();
    if (!summary) {
      return '';
    }
    return [
      summary.out === null ? this.i18n.t('game.jokeren.nobodyOut') : this.say('out', summary.out),
      summary.double ? this.i18n.t('game.jokeren.doubled') : '',
    ].join(' ');
  });

  /** De uitleg bij de instellingen van deze tafel. */
  protected readonly helpLines = computed<readonly TranslationKey[]>(() => {
    const settings = this.state()?.settings;
    if (!settings) {
      return [];
    }
    return [
      'game.jokeren.help.turn',
      'game.jokeren.help.meld',
      settings.opening === 'contract'
        ? 'game.jokeren.help.contract'
        : (`game.jokeren.need.${settings.opening}` as TranslationKey),
      ...(settings.opening === 'free' ? [] : (['game.jokeren.help.points40'] as const)),
      'game.jokeren.help.add',
      ...(settings.swap === 'on' ? (['game.jokeren.help.swap'] as const) : []),
      settings.goOut === 'free' ? 'game.jokeren.help.outFree' : 'game.jokeren.help.out',
      `game.jokeren.help.${settings.penalty}`,
      ...(settings.double === 'on' ? (['game.jokeren.help.double'] as const) : []),
    ];
  });

  protected choose(id: string): void {
    this.selection.update((selection) => {
      const next = new Set(selection);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  protected toggleSort(): void {
    this.sort.update((sort) => (sort === 'suit' ? 'rank' : 'suit'));
    this.selection.set(new Set());
    try {
      localStorage.setItem(SORT_KEY, this.sort());
    } catch {
      // Zonder opslag geldt de keuze alleen nu.
    }
  }

  /** Legt de gekozen combinatie neer, of klaar als het samen nog niet genoeg is. */
  protected async lay(): Promise<void> {
    const meld = this.chosenMeld();
    if (!meld || !this.canPlay()) {
      return;
    }
    const all = [...this.staged(), meld];
    if (this.completes()) {
      await this.send({ type: 'meld', groups: all.map(({ cards }) => cards) });
    } else {
      this.staged.set(all);
      this.selection.set(new Set());
      this.keepFocus();
      afterNextRender(() => this.reveal('.meld--staged:last-of-type'), { injector: this.injector });
    }
  }

  /** Legt aan bij deze combinatie, of ruilt er een joker uit. */
  protected async use(id: number): Promise<void> {
    const meld = this.table().melds.find((other) => other.id === id);
    const chosen = this.chosen();
    if (!meld || !this.canPlay()) {
      return;
    }
    await this.send(
      this.mayExchange(meld)
        ? { type: 'swap', meld: id, card: chosen[0] }
        : { type: 'add', meld: id, cards: chosen },
    );
  }

  protected async discard(): Promise<void> {
    const card = this.discardCard();
    if (card) {
      await this.send({ type: 'discard', card });
    }
  }

  protected async send(move: unknown): Promise<void> {
    if (!this.myTurn()) {
      return;
    }
    this.flights()?.remember();
    await this.submit()(move);
    this.keepFocus();
  }

  /** Een knop die verdwijnt neemt de focus mee; dan gaat die naar het midden van de tafel. */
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

  /** Ligt er zoveel dat je moet scrollen, breng deze combinatie dan in beeld. */
  private reveal(selector: string): void {
    const meld = this.board()?.nativeElement.querySelector<HTMLElement>(selector);
    const list = meld?.parentElement;
    if (meld && list) {
      const [box, frame] = [meld.getBoundingClientRect(), list.getBoundingClientRect()];
      list.scrollTop += Math.max(0, box.bottom - frame.bottom) + Math.min(0, box.top - frame.top);
    }
  }

  private mayExchange(meld: Meld): boolean {
    const [card, ...more] = this.chosen();
    return (
      this.state()?.settings.swap === 'on' && !!card && more.length === 0 && canSwap(meld, card)
    );
  }

  /** Houd je na deze kaarten genoeg over om mee uit te gaan? */
  private keepsOne(playing: number): boolean {
    return this.hand().length - playing >= (this.state()?.settings.goOut === 'free' ? 0 : 1);
  }

  private progress(melds: readonly Meld[], playing: number) {
    return progressOf(this.state()?.requirement ?? 'free', melds, this.hand().length - playing);
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  private rank(card: string): string {
    return 'TJQKA'.includes(card[1]) ? this.i18n.text(`cards.rank.${card[1]}`) : card[1];
  }

  /** Bijvoorbeeld "straatje harten 5 tot en met 8" of "3 keer vrouw". */
  private meldLabel(meld: Meld): string {
    const jokers = meld.cards.filter((card) => card === JOKER).length;
    const suffix = jokers ? this.i18n.t('game.jokeren.withJokers', { count: jokers }) : '';
    if (meld.type === 'set') {
      const card = meld.cards.find((other) => other !== JOKER) ?? '';
      return (
        this.i18n.t('game.jokeren.set', { count: meld.cards.length, rank: this.rank(card) }) +
        suffix
      );
    }
    const at = (position: number): string => this.rank(' ' + ' A23456789TJQKA'[position]);
    const start = meld.start ?? 1;
    return (
      this.i18n.t('game.jokeren.run', {
        suit: this.i18n.text(`cards.suit.${meld.suit}`),
        from: at(start),
        to: at(start + meld.cards.length - 1),
      }) + suffix
    );
  }

  private say(key: string, seat: number, params: Record<string, string | number> = {}): string {
    const suffix = seat === this.mySeatNo() ? '.you' : '';
    return this.i18n.t(`game.jokeren.event.${key}${suffix}` as TranslationKey, {
      name: this.nameOf(seat),
      ...params,
    });
  }

  /** De melding bij een gebeurtenis: op tafel en in het log. */
  private textOf(event: GameEvent): string {
    const seat = event['seat'] as number;
    const list = (items: string[]): string => new Intl.ListFormat(this.i18n.lang()).format(items);
    switch (event.type) {
      case 'dealt':
        return this.say('starts', event['starter'] as number);
      case 'reshuffled':
        return this.i18n.t('game.jokeren.event.reshuffled');
      case 'drew':
        return this.say('drew', seat);
      case 'tookPile':
      case 'discarded':
      case 'swapped':
        return this.say(event.type, seat, { card: cardLabel(this.i18n, event['card'] as string) });
      case 'melded':
        return this.say('melded', seat, {
          melds: list((event['melds'] as readonly LaidMeld[]).map((meld) => this.meldLabel(meld))),
        });
      case 'added':
        return this.say('added', seat, {
          cards: list((event['cards'] as string[]).map((card) => cardLabel(this.i18n, card))),
        });
      case 'roundEnded': {
        const { round, out, scores } = event as unknown as Summary;
        return [
          out === null ? this.i18n.t('game.jokeren.nobodyOut') : this.say('out', out),
          `${this.i18n.t('game.jokeren.roundDone', { round })}: ${scores
            .map((score) => `${this.nameOf(score.seat)} ${score.total}`)
            .join(', ')}`,
        ].join(' ');
      }
      default:
        return '';
    }
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const seat = event['seat'] as number;
    const you = seat === this.mySeatNo();
    const update = (change: (table: Table) => Partial<Table>): void =>
      this.playback.update((table) => ({ ...table, ...change(table) }));
    const held = (table: Table, delta: number, opened = false): readonly PlayerView[] =>
      table.players.map((player) =>
        player.seat === seat
          ? { ...player, cards: player.cards + delta, opened: player.opened || opened }
          : player,
      );

    if (event.type === 'roundEnded') {
      await this.showSummary(event as unknown as Summary);
      return;
    }
    this.announcement.set(this.textOf(event));
    this.acting.set(event.type);
    this.changed.set(new Set());
    const sound = SOUNDS[event.type];
    if (sound) {
      this.fx.play(sound);
    }
    const arrived = you ? this.arrivedCard(event) : null;
    const flew = await this.flyEvent(event, arrived);

    switch (event.type) {
      case 'dealt': {
        const round = event['round'] as number;
        this.fresh.set(null);
        update((table) => ({
          round,
          seat: event['starter'] as number,
          stock: 108 - table.players.length * 13 - 1,
          top: event['top'] as string,
          pile: 1,
          melds: [],
          players: table.players.map((player) => ({ ...player, cards: 13, opened: false })),
          // Is de server al een ronde verder, dan zijn deze kaarten niet meer bekend.
          hand: this.state()?.round === round ? (this.state()?.hand ?? []) : [],
        }));
        break;
      }
      case 'reshuffled':
        update(() => ({ stock: event['count'] as number, pile: 1 }));
        break;
      case 'drew':
      case 'tookPile':
        if (you) {
          this.fresh.set(arrived);
        }
        update((table) => ({
          seat,
          players: held(table, 1),
          hand: arrived ? [...table.hand, arrived] : table.hand,
          ...(event.type === 'drew'
            ? { stock: Math.max(table.stock - 1, 0) }
            : { pile: Math.max(table.pile - 1, 0), top: this.topAfterTaking(table) }),
        }));
        break;
      case 'melded': {
        const melds = event['melds'] as readonly LaidMeld[];
        const cards = melds.flatMap((meld) => meld.cards);
        update((table) => ({
          seat,
          players: held(table, -cards.length, true),
          melds: [...table.melds, ...melds],
          hand: you ? without(table.hand, cards) : table.hand,
        }));
        this.changed.set(new Set(melds.map((meld) => meld.id)));
        break;
      }
      case 'added':
      case 'swapped': {
        const meld = event['meld'] as LaidMeld;
        const cards =
          event.type === 'added' ? (event['cards'] as string[]) : [event['card'] as string];
        const back = event.type === 'swapped' ? [JOKER] : [];
        update((table) => ({
          seat,
          players: held(table, back.length - cards.length),
          melds: table.melds.map((other) => (other.id === meld.id ? meld : other)),
          hand: you ? [...without(table.hand, cards), ...back] : table.hand,
        }));
        this.changed.set(new Set([meld.id]));
        break;
      }
      case 'discarded': {
        const card = event['card'] as string;
        if (you) {
          this.fresh.set(null);
        }
        update((table) => ({
          seat,
          players: held(table, -1),
          top: card,
          pile: table.pile + 1,
          hand: you ? without(table.hand, [card]) : table.hand,
        }));
        break;
      }
    }
    return this.playback.pause((EVENT_MS[event.type]?.[flew ? 1 : 0] ?? 0) * (you ? OWN_PACE : 1));
  }

  private async showSummary(summary: Summary): Promise<void> {
    this.playback.update((table) => ({
      ...table,
      players: table.players.map((player) => ({
        ...player,
        total: summary.scores.find((score) => score.seat === player.seat)?.total ?? player.total,
      })),
    }));
    this.announcement.set('');
    this.acting.set(null);
    // Na de laatste ronde blijft de telling vanzelf staan.
    const next = this.state()?.phase !== 'over' || this.state()?.round !== summary.round;
    await this.end.show(summary, next);
    this.keepFocus();
  }

  /** De kaart onder de gepakte; alleen bekend als het de stand van nu is. */
  private topAfterTaking(table: Table): string | null {
    const state = this.state();
    return state && state.pile.count === table.pile - 1 ? state.pile.top : null;
  }

  /** Welke kaart jij bij deze gebeurtenis kreeg; null als dat niet meer te zien is. */
  private arrivedCard(event: GameEvent): string | null {
    if (event.type === 'tookPile') {
      return event['card'] as string;
    }
    const state = this.state();
    const table = this.playback.table();
    if (event.type !== 'drew' || state?.round !== table.round) {
      return null;
    }
    const fresh = without(state.hand, table.hand);
    return fresh.length === 1 ? fresh[0] : null;
  }

  /** Laat de kaarten van een gebeurtenis vliegen; de stand verandert pas daarna. */
  private async flyEvent(event: GameEvent, arrived: string | null): Promise<boolean> {
    const flights = this.flights();
    if (!flights?.ready() || event.type === 'dealt' || event.type === 'reshuffled') {
      return false;
    }
    const seat = event['seat'] as number;
    const you = seat === this.mySeatNo();
    const home = flights.box(you ? 'hand' : `seat-${seat}`);
    const from = (card: string) => (you ? flights.own(card) : home);
    const before = this.playback.table();
    let list: Flight[];
    switch (event.type) {
      case 'drew':
        list = [{ card: arrived, from: flights.box('stock'), to: home }];
        break;
      case 'tookPile':
        list = [{ card: event['card'], from: flights.box('pile'), to: home }];
        break;
      case 'discarded':
        list = [
          { card: event['card'], from: from(event['card'] as string), to: flights.box('pile') },
        ];
        break;
      case 'melded': {
        const melds = event['melds'] as readonly LaidMeld[];
        const sources = melds
          .flatMap((meld) => meld.cards)
          .map((card) => ({ card, from: from(card) }));
        // De combinaties krijgen alvast hun plek, nog onzichtbaar.
        this.arriving.set(new Set(melds.map((meld) => meld.id)));
        this.playback.update((table) => ({ ...table, melds: [...table.melds, ...melds] }));
        await flights.rendered();
        this.reveal(`[data-spot="meld-${melds[melds.length - 1].id}"]`);
        const targets = melds.flatMap((meld) => flights.boxes(`meld-${meld.id}`, 'dg-card'));
        list = sources.map((source, index) => ({ ...source, to: targets[index] ?? null }));
        break;
      }
      default: {
        this.reveal(`[data-spot="meld-${(event['meld'] as LaidMeld).id}"]`);
        const spot = flights.box(`meld-${(event['meld'] as LaidMeld).id}`, 'dg-card');
        const cards = (event['cards'] as string[] | undefined) ?? [event['card'] as string];
        list = cards.map((card) => ({ card, from: from(card), to: spot }));
        if (event.type === 'swapped') {
          list.push({ card: JOKER, from: spot, to: home });
        }
      }
    }
    const pace = this.playback.pace() * (you ? 0.6 : 0.8);
    const flew = await flights.fly(list, { duration: 1000 * pace, stagger: 130 * pace });
    this.arriving.set(new Set());
    this.playback.update(() => before);
    return flew;
  }
}

function readSort(): 'suit' | 'rank' {
  try {
    return localStorage.getItem(SORT_KEY) === 'rank' ? 'rank' : 'suit';
  } catch {
    return 'suit';
  }
}
