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
import { cardLabel } from '../cards/card-label';
import { CardBackFan } from '../cards/card-back-fan';
import { CardFan, FanCard } from '../cards/card-fan';
import { Box, CardFlights, FLIGHT_MS, Flight, STAGGER_MS } from '../cards/card-flights';
import { CardPreferences } from '../cards/card-preferences';
import { OpenHand, OpenHands } from '../cards/open-hands';
import { PlayingCard } from '../cards/playing-card';
import { RoundEnd } from '../shared/round-end';
import { RoundNav } from '../shared/round-nav';
import { TablePlayback } from '../shared/table-playback';
import { CanastaMeld } from './canasta-meld';
import { CanastaNeed } from './canasta-need';
import {
  MeldGroup,
  canastaKind,
  isMeld,
  isRedThree,
  isWild,
  mergeGroups,
  sortMelds,
  valueOf,
  wildCount,
  without,
} from './canasta-rules';
import { CanastaStack } from './canasta-stack';
import { CanastaSummary, SideScore } from './canasta-summary';

interface PlayerView {
  readonly seat: number;
  readonly side: number;
  readonly cards: number;
}

interface SideView {
  readonly total: number;
  readonly melds: readonly MeldGroup[];
  readonly redThrees: number;
  readonly redPoints: number;
  readonly minimum: number;
}

/** De kijk op het spel, zoals `Canasta::view()` op de server hem geeft. */
export interface CanastaView {
  readonly variant: '1v1' | '1v1v1' | '2v2';
  readonly round: number;
  readonly phase: 'draw' | 'play' | 'answer' | 'over';
  readonly settings: { readonly target: string; readonly askPartner?: 'on' | 'off' };
  readonly turnSeat: number | null;
  readonly stock: number;
  readonly pile: {
    readonly top: string | null;
    /** Hoeveel kaarten er van de stapel te pakken zijn. */
    readonly reachable: number;
    readonly blocked: number;
    /** De rode drie waar alles onder vast ligt. */
    readonly barrier: string | null;
    readonly frozen: boolean;
  };
  readonly players: readonly PlayerView[];
  readonly sides: readonly SideView[];
  readonly hand: readonly string[];
  /** Waarmee je de bovenste kaart van de stapel kunt gebruiken, beste keuze eerst. */
  readonly takeOptions: readonly (readonly string[])[];
  /** Ligt er een joker of twee bovenop: waar je die meteen kwijt kunt, beste keuze eerst. */
  readonly wildOptions: readonly MeldGroup[];
  readonly redPlayed: boolean;
  readonly canAsk: boolean;
  readonly answer: boolean | null;
  readonly last: boolean;
  /** De stapel is geschud: drieën zijn gewone kaarten en de stapel is niet meer te pakken. */
  readonly shuffled: boolean;
}

interface Table {
  readonly round: number;
  readonly seat: number | null;
  readonly stock: number;
  readonly top: string | null;
  readonly reachable: number;
  readonly blocked: number;
  readonly barrier: string | null;
  readonly players: readonly PlayerView[];
  readonly sides: readonly SideView[];
  /** Na het schudden houdt een drie niets meer vast. */
  readonly shuffled: boolean;
  /** Je eigen kaarten; die van de server lopen al voor. */
  readonly hand: readonly string[];
}

interface Summary {
  readonly round: number;
  readonly out: number | null;
  /** Wat iedereen aan het eind nog in zijn hand had. */
  readonly hands: readonly OpenHand[];
  readonly scores: readonly SideScore[];
}

/** Waarom iets niet kan; de sleutel van de uitleg. */
type Refusal = 'wildOnly' | 'oneRank' | 'invalid' | 'keepOne' | 'keepTwo' | 'blackThrees' | null;

const PLACES = ['left', 'right', 'mine'];

/** Zo lang is een zet te volgen als er geen kaart beweegt. */
const EVENT_MS: Readonly<Record<string, number>> = {
  dealt: 1200,
  reshuffled: 4500,
  drew: 1500,
  tookPile: 2000,
  melded: 2200,
  redThree: 2000,
  discarded: 1700,
  turnEnded: 800,
  asked: 1800,
  answered: 1800,
};

/** Is een kaart al zichtbaar gevlogen, dan is er minder tijd nodig om de zet te volgen. */
const AFTER_FLIGHT_MS: Readonly<Record<string, number>> = {
  reshuffled: 2500,
  drew: 450,
  tookPile: 700,
  melded: 1000,
  redThree: 1000,
  discarded: 650,
};

/** Wat je hoort als een ander of jijzelf dit doet. */
const SOUNDS: Readonly<Record<string, FxKind>> = {
  dealt: 'card',
  reshuffled: 'boom',
  drew: 'card',
  tookPile: 'pop',
  melded: 'place',
  redThree: 'coin',
  discarded: 'card',
};

/** Je eigen zet ken je al; die hoeft minder lang te blijven staan. */
const OWN_PACE = 0.4;
/** Kaarten vliegen hier iets rustiger dan bij de andere spellen. */
const SLOWER = 1.2;

/**
 * De tafel van Canasta, voor alle drie de varianten: de speelvelden van de anderen boven, met
 * hun dichte hand erbij, het jouwe eronder, en je hand als waaier onderaan. Eerste combinaties van een ronde leg je klaar
 * tot ze samen genoeg punten zijn.
 */
@Component({
  selector: 'dg-canasta',
  imports: [
    Avatar,
    CanastaMeld,
    CanastaNeed,
    CanastaStack,
    CanastaSummary,
    CardBackFan,
    CardFan,
    CardFlights,
    FanCard,
    Modal,
    OpenHands,
    PlayingCard,
    RoundNav,
  ],
  styleUrl: './canasta.scss',
  template: `
    @if (state(); as state) {
      <div class="canasta" [class.canasta--summary]="points()">
        <dg-card-flights />
        <div class="bar">
          <button type="button" class="bar__help" (click)="helpOpen.set(true)">
            <span aria-hidden="true">?</span>
            <span class="sr-only">{{ i18n.t('game.canasta.help') }}</span>
          </button>
          <div class="meta">
            @if (table().shuffled && !summary()) {
              <p class="meta__turned">{{ i18n.t('game.canasta.shuffled') }}</p>
            }
            @if (metaText()) {
              <p>{{ metaText() }}</p>
            }
            @if (!prefs.moves()) {
              <button type="button" class="meta__move" (click)="prefs.movement.set('on')">
                {{ i18n.t('game.canasta.moveOn') }}
              </button>
            }
          </div>
        </div>
        @if (points(); as summary) {
          <p class="message" aria-live="polite">{{ summaryText() }}</p>
          <dg-canasta-summary
            [caption]="i18n.t('game.canasta.roundDone', { round: summary.round })"
            [scores]="summary.scores"
            [seats]="seats()"
          />
        } @else {
          <div class="field field--{{ sides().length }}">
            @for (side of sides(); track side.index) {
              <section
                class="side side--{{ side.place }}"
                [class.side--mine]="side.mine"
                [class.side--turn]="side.turn"
                [class.side--acting]="side.index === actingSide()"
                [attr.aria-label]="side.label"
              >
                <p class="side__head">
                  <span class="side__title">{{ side.title }}</span>
                  <span class="side__names">
                    @for (player of side.others; track player.seat) {
                      <span
                        class="player"
                        [class.player--turn]="player.turn"
                        [attr.aria-current]="player.turn ? 'true' : null"
                      >
                        <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                        <span class="player__name">{{ player.name }}</span>
                        <dg-card-back-fan
                          [attr.data-spot]="'seat-' + player.seat"
                          [count]="player.cards"
                        />
                      </span>
                    }
                  </span>
                  <span class="side__total"
                    >{{ i18n.t('game.canasta.total', { total: side.total }) }}
                    @if (side.redPoints) {
                      <span class="side__red">{{
                        i18n.t('game.canasta.totalRed', { red: side.redPoints })
                      }}</span>
                    }
                  </span>
                </p>
                @if (side.mine && !side.opened) {
                  <dg-canasta-need
                    [points]="take()?.points ?? stagedPoints()"
                    [minimum]="side.minimum"
                    [withPile]="take() !== null"
                  />
                }
                @if (!side.mine && side.index === actingSide()) {
                  <p class="side__act" aria-hidden="true">{{ announcement() }}</p>
                }
                <div class="side__table" role="group" tabindex="0" [attr.aria-label]="side.label">
                  <ul
                    class="melds"
                    [class.melds--empty]="!side.opened"
                    [attr.aria-label]="i18n.t('game.canasta.melds')"
                    [style.--steps]="side.steps"
                    [style.--one]="side.melds.length"
                    [style.--two]="half(side.melds.length)"
                  >
                    @for (meld of side.melds; track meld.rank) {
                      <li
                        [attr.data-spot]="'meld-' + side.index + '-' + meld.rank"
                        [style.visibility]="
                          arriving().has(side.index + '-' + meld.rank) ? 'hidden' : null
                        "
                      >
                        @if (side.mine) {
                          <button
                            type="button"
                            class="meld"
                            [class.meld--staged]="meld.staged"
                            [class.meld--target]="meld.target"
                            [class.meld--chosen]="meld.chosen"
                            [disabled]="!meld.target"
                            (click)="addTo(meld.rank)"
                          >
                            <span class="sr-only">{{ meld.label }}</span>
                            <dg-canasta-meld [cards]="meld.cards" [kind]="meld.kind" />
                          </button>
                        } @else {
                          <span class="meld">
                            <span class="sr-only">{{ meld.label }}</span>
                            <dg-canasta-meld
                              [cards]="meld.cards"
                              [kind]="meld.kind"
                              [flipped]="true"
                            />
                          </span>
                        }
                      </li>
                    } @empty {
                      <li class="melds__empty">
                        {{
                          i18n.t(side.mine ? 'game.canasta.noMelds.you' : 'game.canasta.noMelds', {
                            minimum: side.minimum,
                          })
                        }}
                      </li>
                    }
                  </ul>
                </div>
              </section>
            }

            <div
              #board
              class="middle"
              role="group"
              tabindex="-1"
              [attr.aria-label]="i18n.t('game.canasta.table')"
            >
              <dg-canasta-stack
                kind="stock"
                [filled]="table().stock > 0"
                [label]="i18n.t('game.canasta.stock', { count: table().stock })"
                [note]="table().shuffled ? i18n.t('game.canasta.stockTurned') : ''"
                [active]="activeStack() === 'stock'"
              />
              <dg-canasta-stack
                kind="pile"
                [top]="topCard()"
                [barrier]="table().barrier"
                [label]="pileText()"
                [note]="table().shuffled ? i18n.t('game.canasta.pileClosed') : ''"
                [active]="activeStack() === 'pile'"
              />
            </div>
            @if (canasta(); as kind) {
              <p class="canasta-cry canasta-cry--{{ kind }}" aria-hidden="true">
                {{ i18n.t('game.canasta.cry') }}
              </p>
            }
            @if (acting()?.type === 'reshuffled') {
              <div class="turned" aria-hidden="true">
                <strong>{{ i18n.t('game.canasta.turned.title') }}</strong>
                <span>{{ i18n.t('game.canasta.turned.pile') }}</span>
                <span>{{ i18n.t('game.canasta.turned.threes') }}</span>
              </div>
            }
          </div>
          @if (summary(); as summary) {
            <dg-open-hands
              [hands]="summary.hands"
              [seats]="seats()"
              [out]="summary.out"
              [headline]="summaryText()"
            />
          } @else {
            <div class="foot">
              <p class="message" aria-live="polite">{{ message() }}</p>

              <div class="actions">
                @if (myTurn()) {
                  @switch (state.phase) {
                    @case ('answer') {
                      <button type="button" class="button" (click)="answer(true)">
                        {{ i18n.t('game.canasta.yes') }}
                      </button>
                      <button
                        type="button"
                        class="button button--secondary"
                        (click)="answer(false)"
                      >
                        {{ i18n.t('game.canasta.no') }}
                      </button>
                    }
                    @case ('draw') {
                      <button type="button" class="button" (click)="send({ type: 'draw' })">
                        {{ i18n.t('game.canasta.draw') }}
                      </button>
                      @if (take(); as take) {
                        @if (take.choices.length > 1) {
                          <label class="target">
                            {{ i18n.t('game.canasta.wildTo', { card: take.label }) }}
                            <select #target (change)="chooseTarget(target.value)">
                              @for (choice of take.choices; track choice.rank) {
                                <option
                                  [value]="choice.rank"
                                  [selected]="choice.rank === take.rank"
                                >
                                  {{ choice.label }}
                                </option>
                              }
                            </select>
                          </label>
                        }
                        <button
                          type="button"
                          class="button button--secondary"
                          [disabled]="!take.allowed"
                          (click)="takePile()"
                        >
                          {{ i18n.t('game.canasta.take', { count: state.pile.reachable }) }}
                        </button>
                      }
                    }
                    @case ('play') {
                      @if (redThree(); as red) {
                        <button
                          type="button"
                          class="button button--red"
                          (click)="send({ type: 'playRedThree', card: red })"
                        >
                          {{ i18n.t('game.canasta.playRed') }}
                        </button>
                      }
                      @if (state.redPlayed) {
                        <button
                          type="button"
                          class="button button--secondary"
                          (click)="send({ type: 'endTurn' })"
                        >
                          {{ i18n.t('game.canasta.endTurn') }}
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="button button--secondary"
                          [disabled]="discardCard() === null"
                          (click)="discard()"
                        >
                          {{
                            i18n.t(
                              state.hand.length === 1
                                ? 'game.canasta.goOut'
                                : 'game.canasta.discard'
                            )
                          }}
                        </button>
                      }
                      @if (state.canAsk) {
                        <button
                          type="button"
                          class="button button--secondary"
                          (click)="send({ type: 'askOut' })"
                        >
                          {{ i18n.t('game.canasta.ask') }}
                        </button>
                      }
                    }
                  }
                  @if (canChoose()) {
                    <button
                      type="button"
                      class="button"
                      [disabled]="chosenGroups().length === 0"
                      (click)="meld()"
                    >
                      {{ i18n.t(completes() ? 'game.canasta.meld' : 'game.canasta.stage') }}
                    </button>
                  }
                  @if (staged().length) {
                    <button type="button" class="button button--secondary" (click)="staged.set([])">
                      {{ i18n.t('game.canasta.unstage') }}
                    </button>
                  }
                }
              </div>
            </div>

            <div
              class="hand"
              data-spot="hand"
              role="group"
              [attr.aria-label]="i18n.t('game.canasta.hand')"
            >
              <dg-card-fan [count]="hand().length">
                @for (item of hand(); track item.id) {
                  <button
                    type="button"
                    [dgFanCard]="$index"
                    [attr.data-card]="item.card"
                    [lifted]="item.selected"
                    [disabled]="!canChoose() || item.locked"
                    [attr.aria-pressed]="item.selected"
                    (click)="choose(item.id)"
                  >
                    <span class="sr-only">{{ item.label }}</span>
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
          [title]="i18n.t('game.canasta.help')"
          [open]="helpOpen()"
          (closed)="helpOpen.set(false)"
        >
          <p>{{ i18n.t('game.canasta.help.turn') }}</p>
          <p>{{ i18n.t('game.canasta.help.meld') }}</p>
          <p>{{ i18n.t('game.canasta.help.pile') }}</p>
          <p>{{ i18n.t('game.canasta.help.red') }}</p>
          <p>{{ i18n.t('game.canasta.help.shuffled') }}</p>
          <p>{{ i18n.t('game.canasta.help.out') }}</p>
          <p>{{ i18n.t('game.canasta.help.score') }}</p>
        </dg-modal>
      </div>
    }
  `,
})
export class Canasta {
  protected readonly i18n = inject(I18n);
  protected readonly prefs = inject(CardPreferences);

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
  /** Nieuwe combinaties waarvan de kaarten nog onderweg zijn (partij en rang). */
  protected readonly arriving = signal<ReadonlySet<string>>(new Set());
  private readonly injector = inject(Injector);

  protected readonly state = computed(() => this.view() as CanastaView | undefined);
  private readonly shuffled = computed(() => this.state()?.shuffled ?? false);
  protected readonly announcement = signal('');
  /** De gebeurtenis die nu wordt nagespeeld. */
  protected readonly acting = signal<GameEvent | null>(null);
  /** Deze zet maakt een canasta vol: dat mag de hele tafel zien. */
  protected readonly canasta = signal<'natural' | 'mixed' | null>(null);
  private readonly fx = inject(Fx);
  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      round: state?.round ?? 0,
      seat: state?.turnSeat ?? null,
      stock: state?.stock ?? 0,
      top: state?.pile.top ?? null,
      reachable: state?.pile.reachable ?? 0,
      blocked: state?.pile.blocked ?? 0,
      barrier: state?.pile.barrier ?? null,
      players: state?.players ?? [],
      sides: state?.sides ?? [],
      shuffled: state?.shuffled ?? false,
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
      this.canasta.set(null);
    },
    (event) => this.textOf(event),
  );
  protected readonly table = this.playback.table;
  protected readonly helpOpen = signal(false);

  /** In het veld van deze partij gebeurt nu iets. */
  protected readonly actingSide = computed(() => {
    const seat = this.acting()?.['seat'];
    return this.table().players.find((player) => player.seat === seat)?.side ?? -1;
  });
  /** Waar nu kaarten vandaan komen of heen gaan. */
  protected readonly activeStack = computed(() => {
    const type = this.acting()?.type ?? '';
    return ['drew', 'reshuffled'].includes(type)
      ? 'stock'
      : ['tookPile', 'discarded', 'redThree'].includes(type)
        ? 'pile'
        : null;
  });

  constructor() {
    this.prefs.useTwoColourDeck();
  }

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

  protected readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  private readonly mySide = computed(
    () => this.state()?.players.find((player) => player.seat === this.mySeatNo())?.side ?? -1,
  );
  private readonly side = computed(() => this.state()?.sides[this.mySide()]);
  private readonly opened = computed(() => (this.side()?.melds.length ?? 0) > 0);

  // Je keuze blijft staan zolang jouw kaarten en de fase niet veranderen.
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([state?.round, state?.phase, state?.turnSeat, state?.hand]);
  });
  /** De gekozen kaarten in je hand (`id`). */
  private readonly selection = linkedSignal<string, ReadonlySet<string>>({
    source: this.position,
    computation: () => new Set(),
  });
  /** Klaargelegde combinaties: nog niet verstuurd, want samen nog te weinig punten. */
  protected readonly staged = linkedSignal<string, readonly MeldGroup[]>({
    source: this.position,
    computation: () => [],
  });

  private readonly stagedCards = computed(() => this.staged().flatMap((group) => group.cards));
  protected readonly stagedPoints = computed(() => valueOf(this.stagedCards()));
  /** De rang waar je een joker of twee van de stapel bij wilt leggen. */
  private readonly targetRank = linkedSignal<string, string | null>({
    source: this.position,
    computation: () => null,
  });
  private readonly handLeft = computed(() => without(this.table().hand, this.stagedCards()));
  protected readonly redThree = computed(() =>
    this.shuffled() ? null : (this.state()?.hand.find(isRedThree) ?? null),
  );

  /** Voor de stapel moet je soms al combinaties klaarleggen om aan het minimum te komen. */
  protected readonly canChoose = computed(() => {
    const phase = this.state()?.phase;
    return (
      this.myTurn() &&
      (phase === 'play' || (phase === 'draw' && !this.opened() && this.take() !== null))
    );
  });

  /** Wat er gebeurt als je de stapel pakt; null als dat niet kan. */
  protected readonly take = computed(() => {
    const state = this.state();
    const top = state?.pile.top;
    if (!state || state.phase !== 'draw' || !top) {
      return null;
    }
    const wild = isWild(top);
    const options: readonly MeldGroup[] = wild
      ? (state.wildOptions ?? [])
      : state.takeOptions.slice(0, 1).map((cards) => ({ rank: top[1], cards }));
    const option = options.find(({ rank }) => rank === this.targetRank()) ?? options[0];
    if (!option) {
      return null;
    }
    const { rank, cards } = option;
    // De bovenste kaart telt niet mee: de punten komen uit je eigen hand.
    const points = valueOf([...cards, ...this.stagedCards()]);
    const base = [top, ...cards];
    // De rest van de stapel; bij een stapel van een kaart nog een van de stok, als die er is.
    const drawn = state.pile.reachable - 1 || Math.min(1, state.stock + state.pile.blocked);
    const left = state.hand.length - cards.length - this.stagedCards().length + drawn;
    const melds = mergeGroups(this.side()?.melds ?? [], [{ rank, cards: base }, ...this.staged()]);
    const enoughPoints = this.opened() || points >= (this.side()?.minimum ?? 0);
    const enoughCards = left >= 2 || (left === 1 && this.mayGoOut(melds));
    return {
      cards,
      rank,
      wild,
      label: cardLabel(this.i18n, top),
      choices: options.map((choice) => ({
        rank: choice.rank,
        label: this.i18n.t(
          choice.cards.length ? 'game.canasta.wildTo.new' : 'game.canasta.wildTo.meld',
          {
            name: this.rankName(choice.rank, choice.cards),
            count: this.side()?.melds.find((meld) => meld.rank === choice.rank)?.cards.length ?? 0,
          },
        ),
      })),
      base,
      points,
      enoughPoints,
      allowed: enoughPoints && enoughCards,
    };
  });

  /** Je hand van laag naar hoog, elke kaart apart te kiezen. */
  protected readonly hand = computed(() => {
    const reserved = [...(this.take()?.cards ?? [])];
    const seen = new Map<string, number>();
    return this.handLeft().map((card) => {
      const copy = seen.get(card) ?? 0;
      seen.set(card, copy + 1);
      // Kaarten die je bij het pakken van de stapel gebruikt, liggen vast; een rode drie heeft een knop.
      const use = reserved.indexOf(card);
      if (use >= 0) {
        reserved.splice(use, 1);
      }
      const locked = use >= 0 || (isRedThree(card) && !this.shuffled());
      const id = `${card}-${copy}`;
      return {
        id,
        card,
        locked,
        selected: !locked && this.selection().has(id),
        label: cardLabel(this.i18n, card),
      };
    });
  });

  private readonly chosen = computed(() =>
    this.hand()
      .filter((item) => item.selected)
      .map((item) => item.card),
  );

  /** De groepen die je keuze vormt, en waarom die (nog) niet neergelegd kunnen worden. */
  private readonly attempt = computed<{ groups: readonly MeldGroup[]; refusal: Refusal }>(() => {
    const chosen = this.chosen();
    const wild = chosen.filter(isWild);
    const ranks = [...new Set(chosen.filter((card) => !isWild(card)).map((card) => card[1]))];
    if (chosen.length === 0) {
      return { groups: [], refusal: null };
    }
    const take = this.take();
    if (ranks.length === 0 && take) {
      // Een wilde kaart bij de combinatie die met de bovenste kaart van de stapel ontstaat.
      ranks.push(take.rank);
    }
    if (ranks.length === 0) {
      return { groups: [], refusal: 'wildOnly' };
    }
    if (ranks.length > 1 && wild.length > 0) {
      return { groups: [], refusal: 'oneRank' };
    }
    const groups = ranks.map((rank) => ({
      rank,
      cards: chosen.filter((card) => isWild(card) || card[1] === rank),
    }));
    const refusal = this.refusalFor(groups);
    return { groups: refusal ? [] : groups, refusal };
  });
  protected readonly chosenGroups = computed(() => this.attempt().groups);

  /** Worden de combinaties met deze keuze echt neergelegd, of alleen klaargelegd? */
  protected readonly completes = computed(() => this.isEnough(this.chosenGroups()));

  protected readonly discardCard = computed(() => {
    const state = this.state();
    const [card, ...more] = this.chosen();
    if (!state || state.phase !== 'play' || state.redPlayed || !card || more.length > 0) {
      return null;
    }
    return state.hand.length > 1 || this.mayGoOut(this.side()?.melds ?? []) ? card : null;
  });

  /** De partij van de speler na jou; die ligt links als er drie zijn. */
  private readonly nextSide = computed(() => {
    const { players } = this.table();
    const me = players.findIndex((player) => player.seat === this.mySeatNo());
    return players[(me + 1) % players.length]?.side;
  });

  protected readonly sides = computed(() => {
    const table = this.table();
    const wild = this.chosen();
    return (
      table.sides
        .map((side, index) => {
          const mine = index === this.mySide();
          const players = table.players
            .filter((player) => player.side === index)
            .map((player) => ({
              ...player,
              name: this.nameOf(player.seat),
              bot: this.seats().find((seat) => seat.seatNo === player.seat)?.kind === 'bot',
              turn: player.seat === table.seat,
            }));
          const take = this.take();
          const staged = (mine ? this.staged() : []).map((group) =>
            group.rank === take?.rank
              ? { rank: group.rank, cards: [...take.base, ...group.cards] }
              : group,
          );
          const melds = sortMelds(mergeGroups(side.melds, staged)).map(({ rank, cards }) => {
            const kind = canastaKind(cards);
            return {
              rank,
              cards,
              kind: kind ?? ('open' as const),
              chosen: mine && take?.wild === true && take.rank === rank,
              staged: staged.some((group) => group.rank === rank),
              target:
                mine &&
                this.canChoose() &&
                wild.length > 0 &&
                wild.every((card) => isWild(card) || card[1] === rank) &&
                this.refusalFor([{ rank, cards: wild }]) === null,
              label: this.i18n.t(
                staged.some((group) => group.rank === rank)
                  ? 'game.canasta.meld.staged'
                  : kind === 'natural'
                    ? 'game.canasta.meld.natural'
                    : kind === 'mixed'
                      ? 'game.canasta.meld.mixed'
                      : 'game.canasta.meld.open',
                { name: this.rankName(rank, cards), count: cards.length, wild: wildCount(cards) },
              ),
            };
          });
          return {
            index,
            mine,
            // Bij drie spelers ligt elke tegenstander aan zijn eigen kant.
            place: mine
              ? ('mine' as const)
              : table.sides.length === 3 && this.nextSide() !== index
                ? ('right' as const)
                : ('left' as const),
            // Je eigen hand ligt al open onderaan.
            others: players.filter((player) => player.seat !== this.mySeatNo()),
            turn: players.some((player) => player.turn),
            title: this.i18n.t(
              !mine
                ? 'game.canasta.field'
                : players.length > 1
                  ? 'game.canasta.field.us'
                  : 'game.canasta.field.you',
            ),
            melds,
            // Zoveel kaarten steken er in de langste kolom onder een andere uit; een canasta is een stapeltje.
            steps: Math.max(
              2,
              ...melds.map((meld) => (meld.kind === 'open' ? meld.cards.length - 1 : 0)),
            ),
            opened: side.melds.length > 0,
            minimum: side.minimum,
            total: side.total,
            redPoints: side.redPoints,
            label: players.map((player) => player.name).join(' + '),
          };
        })
        // Van links naar rechts, en jouw kant als laatste (onderaan).
        .sort((a, b) => PLACES.indexOf(a.place) - PLACES.indexOf(b.place))
    );
  });

  protected readonly topCard = computed(() => {
    const { top, reachable } = this.table();
    return reachable > 0 ? top : null;
  });

  protected readonly pileText = computed(() => {
    const { reachable, blocked } = this.table();
    return this.i18n.t(blocked ? 'game.canasta.pileBlocked' : 'game.canasta.pileCount', {
      count: reachable,
      blocked,
    });
  });

  protected readonly metaText = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    const parts = [this.i18n.t('game.canasta.meta', { target: state.settings.target })];
    if (state.pile.frozen && this.opened()) {
      parts.push(this.i18n.t('game.canasta.frozen'));
    }
    if (state.last) {
      parts.push(this.i18n.t('game.canasta.last'));
    }
    return parts.join(' · ');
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
    if (state.phase === 'answer') {
      const asking =
        state.players[(state.players.findIndex((p) => p.seat === this.mySeatNo()) + 2) % 4];
      return this.i18n.t('game.canasta.asksYou', { name: this.nameOf(asking.seat) });
    }
    const { refusal } = this.attempt();
    if (refusal && !(this.discardCard() && refusal !== 'wildOnly')) {
      return this.i18n.text(`game.canasta.refused.${refusal}`);
    }
    if (state.phase === 'draw') {
      const take = this.take();
      return this.i18n.t(
        state.shuffled
          ? 'game.canasta.turn.shuffled'
          : !take
            ? 'game.canasta.turn.draw'
            : take.allowed
              ? take.wild
                ? 'game.canasta.turn.takeWild'
                : 'game.canasta.turn.take'
              : take.enoughPoints
                ? 'game.canasta.refused.keepTwo'
                : 'game.canasta.turn.takeMore',
        { card: take?.label ?? '' },
      );
    }
    if (state.answer !== null) {
      return this.i18n.t(state.answer ? 'game.canasta.answer.yes' : 'game.canasta.answer.no');
    }
    return this.i18n.t(state.redPlayed ? 'game.canasta.turn.red' : 'game.canasta.turn.play');
  });

  protected readonly summaryText = computed(() => {
    const summary = this.summary();
    if (!summary) {
      return '';
    }
    return summary.out === null
      ? this.i18n.t('game.canasta.nobodyOut')
      : this.say('out', summary.out);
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

  /** Een andere combinatie gebruikt andere kaarten uit je hand, dus wat klaarlag gaat terug. */
  protected chooseTarget(rank: string): void {
    this.targetRank.set(rank);
    this.selection.set(new Set());
    this.staged.set([]);
  }

  /** Zoveel combinaties liggen er naast elkaar bij twee rijen. */
  protected half(count: number): number {
    return Math.ceil(count / 2);
  }

  /** Legt de gekozen kaarten neer, of klaar als ze samen nog niet genoeg zijn. */
  protected async meld(): Promise<void> {
    await this.lay(this.chosenGroups());
  }

  /** Legt de gekozen kaarten aan bij deze combinatie. */
  protected async addTo(rank: string): Promise<void> {
    await this.lay([{ rank, cards: this.chosen() }]);
  }

  private async lay(groups: readonly MeldGroup[]): Promise<void> {
    if (!this.canChoose() || groups.length === 0) {
      return;
    }
    if (this.isEnough(groups)) {
      await this.send({ type: 'meld', groups: mergeGroups(this.staged(), groups) });
    } else {
      this.staged.update((staged) => mergeGroups(staged, groups));
      this.selection.set(new Set());
      this.keepFocus();
    }
  }

  protected async takePile(): Promise<void> {
    const take = this.take();
    if (take?.allowed) {
      await this.send({
        type: 'takePile',
        ...(take.wild ? { rank: take.rank } : {}),
        cards: take.cards,
        groups: this.staged(),
      });
    }
  }

  protected async discard(): Promise<void> {
    const card = this.discardCard();
    if (card) {
      await this.send({ type: 'discard', card });
    }
  }

  protected answer(yes: boolean): Promise<void> {
    return this.send({ type: 'answerOut', yes });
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

  /** Is dit samen genoeg om nu neer te leggen? Vóór het pakken leg je alleen klaar. */
  private isEnough(groups: readonly MeldGroup[]): boolean {
    if (this.state()?.phase !== 'play') {
      return false;
    }
    const cards = [...this.stagedCards(), ...groups.flatMap((group) => group.cards)];
    return this.opened() || valueOf(cards) >= (this.side()?.minimum ?? 0);
  }

  private mayGoOut(melds: readonly MeldGroup[]): boolean {
    const state = this.state();
    return (
      melds.some((meld) => canastaKind(meld.cards) !== null) &&
      state?.answer !== false &&
      !state?.redPlayed
    );
  }

  private refusalFor(groups: readonly MeldGroup[]): Refusal {
    const state = this.state();
    if (!state) {
      return 'invalid';
    }
    const take = this.take();
    const base = mergeGroups(this.side()?.melds ?? [], this.staged());
    const after = mergeGroups(
      take ? mergeGroups(base, [{ rank: take.rank, cards: take.base }]) : base,
      groups,
    );
    if (
      groups.some(
        ({ rank }) =>
          !isMeld(rank, after.find((m) => m.rank === rank)?.cards ?? [], this.shuffled()),
      )
    ) {
      return 'invalid';
    }
    if (state.phase !== 'play') {
      return groups.some(({ rank }) => rank === '3') ? 'blackThrees' : null;
    }
    const rest = without(
      this.handLeft(),
      groups.flatMap((group) => group.cards),
    );
    if (rest.length < 1) {
      return 'keepOne';
    }
    if (rest.length < 2 && !state.redPlayed && !this.mayGoOut(after)) {
      return 'keepTwo';
    }
    if (
      !this.shuffled() &&
      groups.some(({ rank }) => rank === '3') &&
      (rest.length > 1 || state.redPlayed || isRedThree(rest[0]))
    ) {
      return 'blackThrees';
    }
    return null;
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  /** De naam van een combinatie van deze kaarten, bijvoorbeeld "vrouw" of "zwarte drie". */
  private rankName(rank: string, cards: readonly string[]): string {
    if (rank === '3') {
      return this.i18n.t(
        cards.some((card) => isRedThree(card) || isWild(card))
          ? 'game.canasta.three'
          : 'game.canasta.blackThree',
      );
    }
    return 'TJQKA'.includes(rank) ? this.i18n.text(`cards.rank.${rank}`) : rank;
  }

  private say(key: string, seat: number, params: Record<string, string | number> = {}): string {
    const suffix = seat === this.mySeatNo() ? '.you' : '';
    return this.i18n.t(`game.canasta.event.${key}${suffix}` as TranslationKey, {
      name: this.nameOf(seat),
      ...params,
    });
  }

  /** De melding bij een gebeurtenis: boven de tafel en in het log. */
  private textOf(event: GameEvent): string {
    const seat = event['seat'] as number;
    const count = event['count'] as number;
    switch (event.type) {
      case 'dealt':
        return this.say('starts', event['starter'] as number);
      case 'reshuffled':
        return this.i18n.t('game.canasta.event.reshuffled');
      case 'drew':
      case 'tookPile':
        return this.say(count === 1 ? `${event.type}One` : event.type, seat, { count });
      case 'melded':
        return this.say('melded', seat, {
          melds: new Intl.ListFormat(this.i18n.lang()).format(
            sortMelds(event['groups'] as readonly MeldGroup[]).map(
              (group) => `${group.cards.length} × ${this.rankName(group.rank, group.cards)}`,
            ),
          ),
        });
      case 'redThree':
        return this.say('redThree', seat, { points: event['points'] as number });
      case 'discarded':
        return this.say('discarded', seat, {
          card: cardLabel(this.i18n, event['card'] as string),
        });
      case 'turnEnded':
      case 'asked':
        return this.say(event.type, seat);
      case 'answered':
        return this.say(event['yes'] ? 'saidYes' : 'saidNo', seat);
      case 'roundEnded': {
        const { round, out, scores } = event as unknown as Summary;
        const totals = scores.map(
          (score) => `${score.seats.map((s) => this.nameOf(s)).join(' + ')} ${score.total}`,
        );
        return [
          out === null ? this.i18n.t('game.canasta.nobodyOut') : this.say('out', out),
          `${this.i18n.t('game.canasta.roundDone', { round })}: ${totals.join(', ')}`,
        ].join(' ');
      }
      default:
        return '';
    }
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const seat = event['seat'] as number;
    const count = event['count'] as number;
    const update = (change: (table: Table) => Partial<Table>): void =>
      this.playback.update((table) => ({ ...table, ...change(table) }));
    const cards = (table: Table, delta: number): readonly PlayerView[] =>
      table.players.map((player) =>
        player.seat === seat ? { ...player, cards: Math.max(player.cards + delta, 0) } : player,
      );
    const sides = (table: Table, change: (side: SideView) => Partial<SideView>) => {
      const index = table.players.find((player) => player.seat === seat)?.side;
      return table.sides.map((side, i) => (i === index ? { ...side, ...change(side) } : side));
    };

    const you = seat === this.mySeatNo();
    const before = this.playback.table().hand;
    const arrived = you ? this.arrivedCards(event) : [];

    if (event.type !== 'roundEnded') {
      this.announcement.set(this.textOf(event));
    }
    this.acting.set(event);
    this.canasta.set(null);
    const sound = SOUNDS[event.type];
    if (sound) {
      this.fx.play(sound);
    }
    const flew = this.flights()?.ready() === true && (await this.flyEvent(event, arrived));
    if (you) {
      const gone = playedCards(event);
      update(() => ({ hand: [...without(before, gone), ...arrived].sort(byRank) }));
    }
    switch (event.type) {
      case 'dealt': {
        const pile = event['pile'] as readonly string[];
        const barrier = pile.map((card) => card[1]).lastIndexOf('3');
        const starter = event['starter'] as number;
        update((table) => ({
          round: event['round'] as number,
          shuffled: false,
          seat: starter,
          stock: 108 - table.players.length * 13 - pile.length,
          top: pile.at(-1) ?? null,
          reachable: pile.length - barrier - 1,
          blocked: barrier + 1,
          barrier: pile[barrier] ?? null,
          players: table.players.map((player) => ({ ...player, cards: 13 })),
          // Is de server al een ronde verder, dan zijn deze kaarten niet meer bekend.
          hand: this.state()?.round === event['round'] ? (this.state()?.hand ?? []) : [],
          sides: table.sides.map((side) => ({ ...side, melds: [], redThrees: 0, redPoints: 0 })),
        }));
        break;
      }
      case 'reshuffled':
        // Alleen rode drieën van deze beurt blijven liggen; die houden vanaf nu niets meer vast.
        update((table) => {
          const kept = Math.max(table.blocked + table.reachable - count, 0);
          return {
            // Wat er nog lag wordt ook gepakt en gaat er zo meteen in `drew` af.
            stock: table.stock + count,
            shuffled: true,
            top: kept ? table.barrier : null,
            reachable: kept,
            blocked: 0,
            barrier: null,
          };
        });
        break;
      case 'drew':
        update((table) => ({
          seat,
          stock: Math.max(table.stock - count, 0),
          players: cards(table, count),
        }));
        break;
      case 'tookPile':
        update((table) => ({ seat, reachable: 0, players: cards(table, count) }));
        break;
      case 'melded': {
        const groups = event['groups'] as readonly MeldGroup[];
        const made = this.newCanasta(this.playback.table(), seat, groups);
        this.canasta.set(made);
        if (made) {
          this.fx.play('magic');
        }
        update((table) => ({
          seat,
          players: cards(table, -groups.flatMap((group) => group.cards).length),
          sides: sides(table, (side) => ({ melds: mergeGroups(side.melds, groups) })),
        }));
        break;
      }
      case 'redThree': {
        const points = event['points'] as number;
        update((table) => ({
          seat,
          players: cards(table, -1),
          blocked: table.blocked + table.reachable + 1,
          reachable: 0,
          barrier: event['card'] as string,
          sides: sides(table, (side) => ({ redPoints: side.redPoints + points })),
        }));
        break;
      }
      case 'discarded': {
        const card = event['card'] as string;
        update((table) => ({
          seat,
          players: cards(table, -1),
          // Een zwarte drie zet alles vast, ook zichzelf.
          ...(card[1] === '3' && !table.shuffled
            ? { blocked: table.blocked + table.reachable + 1, reachable: 0, barrier: card }
            : { top: card, reachable: table.reachable + 1 }),
        }));
        break;
      }
      case 'roundEnded': {
        const summary = event as unknown as Summary;
        update((table) => ({
          sides: table.sides.map((side, i) => ({ ...side, total: summary.scores[i].total })),
        }));
        this.acting.set(null);
        // Na de laatste ronde blijft de telling vanzelf staan.
        const next = this.state()?.phase !== 'over' || this.state()?.round !== summary.round;
        await this.end.show(summary, next);
        this.keepFocus();
        return;
      }
    }
    return this.playback.pause(
      ((flew ? AFTER_FLIGHT_MS : EVENT_MS)[event.type] ?? 0) * (you ? OWN_PACE : 1),
    );
  }

  /** Is er met deze kaarten een combinatie bij gekomen van zeven of meer? Zuiver gaat voor gemengd. */
  private newCanasta(
    table: Table,
    seat: number,
    groups: readonly MeldGroup[],
  ): 'natural' | 'mixed' | null {
    const side = table.players.find((player) => player.seat === seat)?.side ?? -1;
    const melds = table.sides[side]?.melds ?? [];
    const kinds = mergeGroups(melds, groups)
      .filter((meld) => {
        const old = melds.find((other) => other.rank === meld.rank);
        return !old || canastaKind(old.cards) === null;
      })
      .map((meld) => canastaKind(meld.cards));
    return kinds.includes('natural') ? 'natural' : kinds.includes('mixed') ? 'mixed' : null;
  }

  /** Welke kaarten je bij deze gebeurtenis in je hand kreeg; leeg als dat niet meer te zien is. */
  private arrivedCards(event: GameEvent): readonly string[] {
    const table = this.playback.table();
    const state = this.state();
    const count = event['count'] as number;
    if (state?.round !== table.round || !['drew', 'tookPile'].includes(event.type)) {
      return [];
    }
    const fresh = without(state.hand, table.hand);
    // De bovenste kaart van de stapel gaat meteen naar een combinatie.
    return event.type === 'tookPile'
      ? fresh.slice(0, count - 1)
      : fresh.length === count
        ? fresh
        : [];
  }

  /**
   * Laat de kaarten van een gebeurtenis vliegen. Onderweg zijn ze al weg op de oude plek en nog niet op
   * de nieuwe; daarna staat de tafel weer zoals ervoor en past `playEvent` hem echt aan.
   */
  private async flyEvent(event: GameEvent, arrived: readonly string[]): Promise<boolean> {
    const flights = this.flights();
    if (!flights?.ready() || !(event.type in AFTER_FLIGHT_MS)) {
      return false;
    }
    const before = this.playback.table();
    const seat = event['seat'] as number;
    const you = seat === this.mySeatNo();
    const count = event['count'] as number;
    const player = you ? 'hand' : `seat-${seat}`;
    const pile = flights.box('pile');
    const stock = flights.box('stock');
    // De dichte hand van een ander is klein; de kaart zelf moet onderweg te zien blijven.
    const near = (): Box | null => {
      const box = flights.box(player);
      const scale = you || !box || !stock ? 1 : Math.max(1, (stock.width * 0.6) / box.width);
      return box && { ...box, width: box.width * scale, height: box.height * scale };
    };
    const gone = playedCards(event);
    const leave = (change: Partial<Table> = {}): void =>
      this.playback.update((table) => ({
        ...table,
        ...change,
        seat: seat ?? table.seat,
        hand: you ? without(table.hand, gone) : table.hand,
        players: table.players.map((p) =>
          p.seat === seat ? { ...p, cards: Math.max(p.cards - gone.length, 0) } : p,
        ),
      }));
    // Eerst meten: na de volgende weergave kan de hand smaller zijn.
    const sources = gone.map((card) => (you ? flights.own(card) : near()));
    let list: Flight[];

    switch (event.type) {
      case 'reshuffled':
        leave({ reachable: 0, blocked: 0, barrier: null });
        list = Array.from({ length: Math.min(count, 5) }, () => ({
          card: null,
          from: pile,
          to: stock,
        }));
        break;
      case 'drew':
        leave({ stock: Math.max(before.stock - count, 0) });
        list = Array.from({ length: count }, (_, index) => ({
          card: arrived[index] ?? null,
          from: stock,
          to: near(),
        }));
        break;
      case 'tookPile':
        leave({ reachable: 0 });
        // Alleen de bovenste kaart was voor iedereen te zien.
        list = Array.from({ length: count }, (_, index) => ({
          card: index === 0 ? before.top : (arrived[index - 1] ?? null),
          from: pile,
          to: near(),
        }));
        break;
      case 'melded': {
        const groups = event['groups'] as readonly MeldGroup[];
        const side = before.players.find((p) => p.seat === seat)?.side ?? -1;
        const laid = new Set(before.sides[side]?.melds.map((meld) => meld.rank));
        const fresh = groups.filter((group) => !laid.has(group.rank));
        // Een nieuwe combinatie krijgt alvast haar plek, nog onzichtbaar.
        this.arriving.set(new Set(fresh.map((group) => `${side}-${group.rank}`)));
        leave({
          sides: before.sides.map((s, i) =>
            i === side ? { ...s, melds: mergeGroups(s.melds, fresh) } : s,
          ),
        });
        await flights.rendered();
        list = groups
          .flatMap((group) => group.cards.map((card) => ({ card, rank: group.rank })))
          .map(({ card, rank }, index) => ({
            card,
            from: sources[index],
            to: flights.box(`meld-${side}-${rank}`, 'dg-card'),
          }));
        break;
      }
      default:
        leave();
        list = gone.map((card, index) => ({ card, from: sources[index], to: pile }));
    }
    const pace = this.playback.pace();
    const flew = await flights.fly(list, {
      duration: FLIGHT_MS * SLOWER * pace,
      stagger: STAGGER_MS * SLOWER * pace,
    });
    this.arriving.set(new Set());
    this.playback.update(() => before);
    return flew;
  }
}

/** De kaarten die bij een gebeurtenis open uit een hand gaan. */
function playedCards(event: GameEvent): readonly string[] {
  switch (event.type) {
    case 'melded':
      return (event['groups'] as readonly MeldGroup[]).flatMap((group) => group.cards);
    case 'redThree':
    case 'discarded':
      return [event['card'] as string];
    default:
      return [];
  }
}

/** De volgorde van de hand, gelijk aan `CanastaRules::sort()` op de server. */
const HAND_ORDER = '3456789TJQKA2X';
function byRank(a: string, b: string): number {
  return (
    HAND_ORDER.indexOf(a[1]) - HAND_ORDER.indexOf(b[1]) ||
    Number(isRedThree(b)) - Number(isRedThree(a)) ||
    (a < b ? -1 : a > b ? 1 : 0)
  );
}
