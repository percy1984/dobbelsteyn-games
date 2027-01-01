import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { GameEventFeed } from '../../core/games/game-event-feed';
import { logEvents } from '../../core/games/game-log';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';
import { BigMoment, Moment } from '../cards/big-moment';
import { CardBackFan } from '../cards/card-back-fan';
import { Box, CardFlights } from '../cards/card-flights';
import { OpenHands } from '../cards/open-hands';
import { PlayingCard } from '../cards/playing-card';
import { RoundEnd } from '../shared/round-end';
import { RoundNav } from '../shared/round-nav';
import { RoundScore, RoundSummary } from '../shared/round-summary';
import { COURT_TONES, CourtArt } from './court-art';
import { CourtCardFace } from './court-card';
import { CourtCard, Edition, cardsOf, valueOf } from './court-cards';

interface PlayerView {
  readonly seat: number;
  readonly tokens: number;
  readonly cards: number;
  readonly out: boolean;
  readonly safe: boolean;
  readonly discards: readonly CourtCard[];
  /** De kaart die jij van deze speler zag en die hij nog heeft. */
  readonly known: CourtCard | null;
}

/** De kijk op het spel, zoals `CourtMail::view()` op de server hem geeft. */
export interface HofpostView {
  readonly round: number;
  readonly phase: 'play' | 'keep' | 'over';
  readonly settings: { readonly edition: Edition; readonly tokens: 'standard' | 'short' };
  readonly goal: number;
  readonly deck: number;
  readonly open: readonly CourtCard[];
  readonly turnSeat: number | null;
  readonly players: readonly PlayerView[];
  readonly hand: readonly CourtCard[];
  readonly moves: readonly { readonly card: CourtCard; readonly targets: readonly number[] }[];
}

interface PlayedEvent extends GameEvent {
  readonly seat: number;
  readonly card: CourtCard;
  readonly target: number | null;
  readonly guess: CourtCard | null;
  readonly result: 'hit' | 'miss' | 'won' | 'tie' | 'lost' | null;
}

interface RoundEndedEvent extends GameEvent {
  readonly round: number;
  readonly winners: readonly number[];
  readonly spy: number | null;
  readonly hands: readonly { readonly seat: number; readonly card: CourtCard }[];
  readonly scores: readonly RoundScore[];
}

/** Wat er te zien is. Tijdens het afspelen loopt de view daarop voor. */
interface Table {
  readonly round: number;
  readonly players: readonly PlayerView[];
  readonly hand: readonly CourtCard[];
}

/** Wat je gekozen hebt; `index` is de plek in je hand, want je kunt twee dezelfde kaarten hebben. */
interface Choice {
  readonly index: number;
  readonly target: number | null;
  readonly guess: CourtCard | null;
  /** Welke van de twee overgebleven kaarten helemaal onderop komt (kanselier). */
  readonly under: number;
}

const PLAY_MS = 1700;
const EFFECT_MS = 1300;
const KEEP_MS = 900;
/** Zo lang krijg je om een gespeelde kaart te lezen; hij blijft daarna gewoon liggen. */
const READ_MS = 1100;
/** Een kaart van de stapel pakken, en er een op tafel leggen. */
const DRAW = { duration: 380 };
const THROW = { duration: 520 };
/** De maat van een vliegende kaart uit je hand. */
const CARD = { width: 104, height: 146 };

/** De tafel van Hofpost: spelers met hun gespeelde kaarten, jouw hand en de keuzes bij een kaart. */
@Component({
  selector: 'dg-hofpost',
  imports: [
    Avatar,
    BigMoment,
    CardBackFan,
    CardFlights,
    CourtArt,
    CourtCardFace,
    OpenHands,
    PlayingCard,
    RoundNav,
    RoundSummary,
  ],
  styleUrl: './hofpost.scss',
  template: `
    @if (state(); as state) {
      <div class="hof" [class.hof--summary]="points()" [class.hof--choosing]="choice()">
        <dg-card-flights>
          <ng-template let-card>
            <dg-court-card [card]="card" [edition]="state.settings.edition" />
          </ng-template>
        </dg-card-flights>
        <p class="hof__meta">{{ metaText() }}</p>
        <ul
          class="players"
          [style.--cols]="players().length > 4 ? 3 : 2"
          [attr.aria-label]="i18n.t('game.hofpost.players')"
        >
          @for (player of players(); track player.seat) {
            <li
              class="player"
              [class.player--turn]="player.turn"
              [class.player--out]="player.out"
              [class.player--me]="player.me"
              [class.player--target]="choice()?.target === player.seat"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <span class="player__face">
                <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                <dg-card-back-fan
                  [attr.data-spot]="'seat-' + player.seat"
                  [count]="player.cards"
                  [showCount]="false"
                />
              </span>
              <span class="player__name">{{ player.name }}</span>
              <span class="player__tokens" aria-hidden="true">
                @for (won of player.seals; track $index) {
                  <span class="player__seal" [class.player__seal--won]="won"></span>
                }
              </span>
              <span class="sr-only">{{ player.spoken }}</span>
              <span
                class="player__cards"
                [attr.data-spot]="'played-' + player.seat"
                aria-hidden="true"
              >
                @for (card of player.discards; track $index) {
                  <span class="chip" [style.--tone]="tones[card]">{{ value(card) }}</span>
                }
              </span>
              @if (player.note) {
                <span class="player__note">{{ player.note }}</span>
              }
              @if (player.targetable) {
                <button
                  type="button"
                  class="player__pick"
                  [attr.aria-label]="i18n.t('game.hofpost.pick', { name: player.name })"
                  [attr.aria-pressed]="choice()?.target === player.seat"
                  (click)="pickTarget(player.seat)"
                ></button>
              }
            </li>
          }
        </ul>

        <div class="yard" aria-hidden="true">
          <div class="deck" data-spot="deck" [class.deck--empty]="state.deck === 0">
            <dg-card />
            <span class="deck__count">{{ state.deck }}</span>
          </div>
          <div class="yard__spot" data-spot="stage">
            @if (spot(); as spot) {
              @for (card of [spot]; track card) {
                <dg-court-card
                  class="yard__card"
                  [card]="card.card"
                  [edition]="state.settings.edition"
                />
              }
            }
          </div>
          @if (spotlight(); as light) {
            <div class="yard__who">
              @for (player of light.players; track $index) {
                @if ($index > 0) {
                  <span class="yard__arrow"></span>
                }
                <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
              }
              @if (light.guess) {
                <span class="yard__guess">{{ light.guess }}?</span>
              }
            </div>
          }
        </div>

        @if (moment(); as moment) {
          <dg-big-moment [moment]="moment" [seats]="seats()" />
        }

        <div
          #board
          class="hof__board"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.hofpost.hand')"
        >
          <p class="hof__message" aria-live="polite">{{ message() }}</p>
          <p class="sr-only" aria-live="polite">{{ news() }}</p>

          @if (points(); as summary) {
            <dg-round-summary
              [caption]="i18n.t('game.hofpost.roundDone', { round: summary.round })"
              [scores]="summary.scores"
              [seats]="seats()"
              [highestFirst]="true"
            >
              <p class="hof__result">{{ resultText() }}</p>
            </dg-round-summary>
          } @else if (summary()) {
            <dg-open-hands
              [hands]="openHands()"
              [seats]="seats()"
              [headline]="resultText()"
              [labelOf]="labelOf"
            >
              <ng-template let-card>
                <dg-court-card [card]="card" [edition]="state.settings.edition" />
              </ng-template>
            </dg-open-hands>
          } @else {
            <div class="desk">
              <div class="hand" data-spot="hand" [class.hand--compact]="detail()">
                @for (card of table().hand; track $index) {
                  <button
                    type="button"
                    class="court"
                    [attr.data-card]="card"
                    [class.court--selected]="choice()?.index === $index"
                    [class.court--blocked]="myTurn() && !canPick(card)"
                    [disabled]="!canPick(card)"
                    [attr.aria-pressed]="choice()?.index === $index"
                    (click)="pickCard($index)"
                  >
                    <dg-court-card
                      [card]="card"
                      [edition]="state.settings.edition"
                      [effect]="true"
                      [layout]="detail() ? 'row' : 'card'"
                    />
                  </button>
                }
              </div>

              @if (guessing()) {
                <div class="guesses" role="group" [attr.aria-label]="i18n.t('game.hofpost.guess')">
                  @for (card of guesses(); track card) {
                    <button
                      type="button"
                      class="guess"
                      [class.guess--selected]="choice()?.guess === card"
                      [attr.aria-pressed]="choice()?.guess === card"
                      (click)="pickGuess(card)"
                    >
                      <dg-court-art [card]="card" />
                      <span class="guess__value">{{ value(card) }}</span>
                      <span class="guess__name">{{ name(card) }}</span>
                    </button>
                  }
                </div>
              }

              @if (rest(); as rest) {
                <div class="under" role="group" [attr.aria-label]="i18n.t('game.hofpost.under')">
                  <span aria-hidden="true">{{ i18n.t('game.hofpost.under') }}</span>
                  @for (card of rest; track $index) {
                    <button
                      type="button"
                      class="under__card"
                      [class.under__card--selected]="choice()?.under === $index"
                      [attr.aria-pressed]="choice()?.under === $index"
                      (click)="pickUnder($index)"
                    >
                      {{ name(card) }}
                    </button>
                  }
                </div>
              }
            </div>

            @if (choice()) {
              <button
                type="button"
                class="button button--big hof__play"
                [disabled]="!move() || !myTurn()"
                (click)="send()"
              >
                {{ playText() }}
              </button>
            }
          }
        </div>

        @if (summary()) {
          <dg-round-nav
            class="hof__nav"
            [cards]="end.cards()"
            [next]="end.next()"
            [hands]="openHands().length > 0"
            (toggled)="end.toggle()"
            (proceed)="end.proceed()"
          />
        }

        <details class="hof__help">
          <summary>{{ i18n.t('game.hofpost.help') }}</summary>
          <p>{{ i18n.t('game.hofpost.help.turn') }}</p>
          <p>{{ i18n.t('game.hofpost.help.end', { goal: state.goal }) }}</p>
          @if (state.open.length > 0) {
            <p>{{ i18n.t('game.hofpost.open', { cards: names(state.open) }) }}</p>
          }
          <ul class="overview">
            @for (card of cards(); track card.id) {
              <li>
                <strong>{{ card.value }} {{ name(card.id) }}</strong> ({{ card.count }}x):
                {{ i18n.text('game.hofpost.effect.' + card.id) }}
              </li>
            }
          </ul>
        </details>
      </div>
    }
  `,
})
export class Hofpost {
  protected readonly i18n = inject(I18n);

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
  private readonly playback = inject(GamePlayback, { optional: true });
  private readonly feed = new GameEventFeed(logEvents((event) => this.textOf(event)));
  private destroyed = false;

  protected readonly state = computed(() => this.view() as HofpostView | undefined);
  private readonly edition = computed(() => this.state()?.settings.edition ?? '16-cards');
  protected readonly cards = computed(() => cardsOf(this.edition()));
  protected readonly guesses = computed(() =>
    this.cards()
      .map((card) => card.id)
      .filter((card) => card !== 'guard'),
  );

  protected readonly tones = COURT_TONES;
  private readonly fx = inject(Fx);
  /** De laatst gespeelde kaart: die blijft in het midden liggen tot de volgende. */
  protected readonly spot = signal<PlayedEvent | null>(null);
  /** Iemand ligt eruit: groot in beeld. */
  protected readonly moment = signal<Moment | null>(null);
  /** Wie de kaart in het midden speelde, op wie, en wat er geraden werd. */
  protected readonly spotlight = computed(() => {
    const spot = this.spot();
    if (!spot) {
      return null;
    }
    const seats = spot.target === null ? [spot.seat] : [spot.seat, spot.target];
    return {
      players: seats.map((seat) => ({ seat, name: this.nameOf(seat), bot: this.isBot(seat) })),
      guess: spot.guess ? this.name(spot.guess) : '',
    };
  });

  // Het afspelen van de zetlog. `remembered` is het beeld van voor de nieuwe gebeurtenissen.
  private readonly shown = signal<Table | null>(null);
  private remembered: Table = EMPTY;
  private readonly announcement = signal('');
  /** Wat jij na het afspelen te weten kwam; staat ook in beeld, maar wordt zo voorgelezen. */
  protected readonly news = signal('');
  /** De ronde die net klaar is: eerst de kaarten, dan de zegels, tot de speler verdergaat. */
  protected readonly end = new RoundEnd<RoundEndedEvent>();
  protected readonly labelOf = (card: string): string => this.name(card as CourtCard);

  protected readonly table = computed(() => this.shown() ?? tableOf(this.state()));

  /** De tussenstand, of na de laatste ronde de eindstand. */
  protected readonly summary = computed(() => {
    const ended = this.end.round();
    if (ended || this.shown() || this.state()?.phase !== 'over') {
      return ended;
    }
    const last = this.events()
      .filter((event) => event.type === 'roundEnded')
      .at(-1);
    return (last as RoundEndedEvent | undefined) ?? null;
  });
  /** De zegels, als die in beeld zijn in plaats van de kaarten. */
  protected readonly points = computed(() => (this.end.cards() ? null : this.summary()));
  /** De kaarten die aan het eind vergeleken zijn; leeg als er maar een speler overbleef. */
  protected readonly openHands = computed(() =>
    (this.summary()?.hands ?? []).map(({ seat, card }) => ({ seat, cards: [card] })),
  );

  protected readonly myTurn = computed(
    () => !this.disabled() && !this.shown() && this.activeSeats().includes(this.mySeatNo()),
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([state?.round, state?.phase, state?.turnSeat, state?.deck, state?.hand]);
  });
  protected readonly choice = linkedSignal<string, Choice | null>({
    source: this.position,
    computation: () => null,
  });

  private readonly chosenCard = computed(() => {
    const choice = this.choice();
    return choice ? (this.state()?.hand[choice.index] ?? null) : null;
  });
  private readonly targets = computed(
    () => this.state()?.moves.find((move) => move.card === this.chosenCard())?.targets ?? [],
  );
  protected readonly guessing = computed(
    () => this.chosenCard() === 'guard' && this.targets().length > 0,
  );
  /** De twee kaarten die onder de stapel gaan, als hun volgorde uitmaakt. */
  protected readonly rest = computed(() => {
    const choice = this.choice();
    const state = this.state();
    if (!choice || state?.phase !== 'keep') {
      return null;
    }
    const rest = state.hand.filter((_, index) => index !== choice.index);
    return rest.length === 2 && rest[0] !== rest[1] ? rest : null;
  });
  /** Staan er extra keuzes onder de hand? Dan zijn de kaarten kleiner. */
  protected readonly detail = computed(() => this.guessing() || this.rest() !== null);

  protected readonly players = computed(() =>
    this.table().players.map((player) => {
      const turn = !this.shown() && this.state()?.turnSeat === player.seat;
      const note = player.out
        ? this.i18n.t('game.hofpost.out')
        : player.safe
          ? this.i18n.t('game.hofpost.safe')
          : player.known
            ? this.i18n.t('game.hofpost.known', { card: this.name(player.known) })
            : '';
      return {
        seat: player.seat,
        name: this.nameOf(player.seat),
        me: player.seat === this.mySeatNo(),
        bot: this.isBot(player.seat),
        seals: Array.from(
          { length: Math.max(this.state()?.goal ?? 0, player.tokens) },
          (_, index) => index < player.tokens,
        ),
        cards: player.out ? 0 : player.cards,
        out: player.out,
        turn,
        note,
        discards: player.discards,
        spoken: this.i18n.t('game.hofpost.spoken', {
          tokens: player.tokens,
          cards: this.names(player.discards) || this.i18n.t('game.hofpost.nothing'),
        }),
        targetable: this.myTurn() && this.targets().includes(player.seat),
      };
    }),
  );

  /** De zet die nu klaarstaat, of null als er nog iets gekozen moet worden. */
  protected readonly move = computed(() => {
    const state = this.state();
    const choice = this.choice();
    const card = this.chosenCard();
    if (!state || !choice || !card) {
      return null;
    }
    if (state.phase === 'keep') {
      const rest = state.hand.filter((_, index) => index !== choice.index);
      return { type: 'keep', card, bottom: choice.under === 0 ? [...rest].reverse() : rest };
    }
    if (this.targets().length === 0) {
      return { type: 'play', card };
    }
    if (choice.target === null || (this.guessing() && choice.guess === null)) {
      return null;
    }
    return choice.guess === null
      ? { type: 'play', card, target: choice.target }
      : { type: 'play', card, target: choice.target, guess: choice.guess };
  });

  protected readonly metaText = computed(() => {
    const state = this.state();
    return state
      ? this.i18n.t('game.hofpost.meta', {
          round: this.table().round,
          goal: state.goal,
          deck: state.deck,
        })
      : '';
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.shown()) {
      return this.announcement();
    }
    if (!state) {
      return '';
    }
    if (state.phase === 'over') {
      return this.i18n.t('game.hofpost.roundDone', { round: state.round });
    }
    if (state.turnSeat !== this.mySeatNo()) {
      const me = state.players.find((player) => player.seat === this.mySeatNo());
      return me?.out ? this.i18n.t('game.hofpost.youAreOut') : '';
    }
    const card = this.chosenCard();
    if (state.phase === 'keep') {
      return this.i18n.t('game.hofpost.keep');
    }
    if (!card) {
      return state.moves.length === 1 && new Set(state.hand).size > 1
        ? this.i18n.t('game.hofpost.mustCountess')
        : this.i18n.t('game.hofpost.choose');
    }
    if (card === 'princess') {
      return this.i18n.t('game.hofpost.princessWarning');
    }
    if (this.targets().length === 0) {
      return NEEDS_TARGET.includes(card)
        ? this.i18n.t('game.hofpost.noTarget')
        : this.i18n.text(`game.hofpost.effect.${card}`);
    }
    return this.choice()?.target === null
      ? this.i18n.t('game.hofpost.chooseTarget')
      : this.guessing()
        ? this.i18n.t('game.hofpost.chooseGuess')
        : this.i18n.text(`game.hofpost.effect.${card}`);
  });

  protected readonly playText = computed(() => {
    const card = this.chosenCard();
    const choice = this.choice();
    if (!card || !choice) {
      return '';
    }
    if (this.state()?.phase === 'keep') {
      return this.i18n.t('game.hofpost.keepCard', { card: this.name(card) });
    }
    if (choice.target === null) {
      return this.i18n.t('game.hofpost.play', { card: this.name(card) });
    }
    const target =
      choice.target === this.mySeatNo()
        ? this.i18n.t('game.hofpost.yourself')
        : this.nameOf(choice.target);
    return choice.guess
      ? this.i18n.t('game.hofpost.playGuess', {
          card: this.name(card),
          name: target,
          guess: this.name(choice.guess),
        })
      : this.i18n.t('game.hofpost.playOn', { card: this.name(card), name: target });
  });

  protected readonly resultText = computed(() => {
    const summary = this.summary();
    if (!summary) {
      return '';
    }
    const winners = summary.winners.map((seat) => this.nameOf(seat)).join(', ');
    return [
      summary.hands.length > 0
        ? this.i18n.t('game.hofpost.compared', {
            cards: summary.hands
              .map(({ seat, card }) => `${this.nameOf(seat)}: ${this.name(card)}`)
              .join(', '),
          })
        : '',
      this.i18n.t('game.hofpost.sealFor', { names: winners }),
      summary.spy === null
        ? ''
        : this.i18n.t('game.hofpost.spyBonus', { name: this.nameOf(summary.spy) }),
    ]
      .filter(Boolean)
      .join(' ');
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));

    let first = true;
    effect(() => {
      const events = this.events();
      untracked(() => {
        this.feed.receive(events);
        if (first) {
          // Bij binnenkomst telt alleen de stand van nu.
          first = false;
          this.feed.fastForward();
          this.remembered = tableOf(this.state());
        } else if (this.feed.pending() > 0 && !this.shown()) {
          void this.playQueue();
        } else if (!this.shown()) {
          this.remembered = tableOf(this.state());
        }
      });
    });
  }

  protected name(card: CourtCard): string {
    return this.i18n.text(`game.hofpost.card.${card}`);
  }

  protected names(cards: readonly CourtCard[]): string {
    return cards.map((card) => this.name(card)).join(', ');
  }

  protected value(card: CourtCard): number {
    return valueOf(this.edition(), card);
  }

  protected canPick(card: CourtCard): boolean {
    const state = this.state();
    return (
      this.myTurn() &&
      (state?.phase === 'keep' || !!state?.moves.some((move) => move.card === card))
    );
  }

  protected pickCard(index: number): void {
    const card = this.state()?.hand[index];
    if (!card || !this.canPick(card)) {
      return;
    }
    if (this.choice()?.index === index) {
      this.choice.set(null);
      return;
    }
    const targets = this.state()?.moves.find((move) => move.card === card)?.targets ?? [];
    // Is er maar een mogelijk doel, dan staat dat al klaar.
    this.choice.set({
      index,
      target: targets.length === 1 ? targets[0] : null,
      guess: null,
      under: 1,
    });
  }

  protected pickTarget(target: number): void {
    this.choice.update((choice) => choice && { ...choice, target });
  }

  protected pickGuess(guess: CourtCard): void {
    this.choice.update((choice) => choice && { ...choice, guess });
  }

  protected pickUnder(under: number): void {
    this.choice.update((choice) => choice && { ...choice, under });
  }

  protected async send(): Promise<void> {
    const move = this.move();
    if (!move || !this.myTurn()) {
      return;
    }
    const button = document.activeElement as HTMLElement | null;
    this.flights()?.remember();
    await this.submit()(move);
    // Mislukt de zet, dan staat de keuze er nog en gaat de focus terug naar de knop.
    afterNextRender(
      () => (this.choice() ? button : this.board()?.nativeElement)?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  private isBot(seatNo: number): boolean {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.kind === 'bot';
  }

  private async playQueue(): Promise<void> {
    const before = this.remembered;
    this.news.set('');
    this.playback?.set(true);
    this.shown.set(before);
    for (let event = this.feed.take(); event; event = this.feed.take()) {
      await this.playEvent(event);
      if (this.destroyed) {
        return;
      }
    }
    if (this.flights()?.ready() === true) {
      await this.flyOwnDraw();
    }
    if (this.destroyed) {
      return;
    }
    this.announcement.set('');
    this.shown.set(null);
    this.remembered = tableOf(this.state());
    this.news.set(this.learned(before, this.remembered));
    this.playback?.set(false);
  }

  /** De melding bij een gebeurtenis, ook voor het log. */
  private textOf(event: GameEvent): string {
    switch (event.type) {
      case 'played':
        return this.playedText(event as PlayedEvent);
      case 'discarded':
      case 'out': {
        const seat = event['seat'] as number;
        const card = event['card'] as CourtCard | null;
        const params = { name: this.nameOf(seat), card: card ? this.name(card) : '' };
        const you = seat === this.mySeatNo();
        return event.type === 'out'
          ? this.i18n.t(you ? 'game.hofpost.event.out.you' : 'game.hofpost.event.out', params)
          : this.i18n.t(
              you ? 'game.hofpost.event.discarded.you' : 'game.hofpost.event.discarded',
              params,
            );
      }
      case 'kept':
        return this.i18n.t('game.hofpost.event.kept', {
          name: this.nameOf(event['seat'] as number),
          count: event['returned'] as number,
        });
      case 'roundEnded':
        return `${this.i18n.t('game.hofpost.roundDone', { round: event['round'] as number })}: ${(
          event['scores'] as readonly RoundScore[]
        )
          .map((score) => `${this.nameOf(score.seat)} ${score.total}`)
          .join(', ')}`;
      default:
        return '';
    }
  }

  private async playEvent(event: GameEvent): Promise<void> {
    switch (event.type) {
      case 'played': {
        const played = event as PlayedEvent;
        const flew = this.flights()?.ready() === true && (await this.flyPlayed(played));
        this.spot.set(played);
        this.fx.play(played.card === 'handmaid' ? 'magic' : 'card');
        this.change(played.seat, (player) => ({
          ...player,
          safe: played.card === 'handmaid',
          // Wie speelt, trok eerst een kaart en houdt er een over.
          cards: 1,
          discards: [...player.discards, played.card],
        }));
        if (played.seat === this.mySeatNo()) {
          this.changeHand((hand) => {
            const index = hand.indexOf(played.card);
            return hand.filter((_, i) => i !== index);
          });
        }
        if (
          played.card === 'king' &&
          played.target !== null &&
          [played.seat, played.target].includes(this.mySeatNo())
        ) {
          // Je nieuwe kaart komt in beeld zodra alles is afgespeeld.
          this.changeHand(() => []);
        }
        this.announcement.set(this.textOf(event));
        await sleep(flew ? READ_MS : PLAY_MS);
        break;
      }
      case 'discarded':
      case 'out': {
        const seat = event['seat'] as number;
        const card = event['card'] as CourtCard | null;
        const out = event.type === 'out';
        this.announcement.set(this.textOf(event));
        if (out) {
          this.fx.play('boom');
          this.moment.set({
            tone: 'bad',
            title: this.i18n.t('game.hofpost.moment.out'),
            sub: this.textOf(event),
            seat,
          });
        }
        const flew =
          this.flights()?.ready() === true && card !== null && (await this.flyAside(seat, card));
        this.change(seat, (player) => ({
          ...player,
          out: player.out || out,
          safe: player.safe && !out,
          discards: card ? [...player.discards, card] : player.discards,
        }));
        if (seat === this.mySeatNo()) {
          this.changeHand(() => []);
        }
        await sleep(flew ? EFFECT_MS / 2 : EFFECT_MS);
        this.moment.set(null);
        break;
      }
      case 'kept':
        this.announcement.set(this.textOf(event));
        this.fx.play('card');
        await sleep(KEEP_MS);
        break;
      case 'roundEnded':
        await this.showRound(event as RoundEndedEvent);
        break;
      case 'dealt':
        this.spot.set(null);
        this.shown.update(
          (table) =>
            table && {
              round: event['round'] as number,
              hand: [],
              players: table.players.map((player) => ({
                ...player,
                out: false,
                safe: false,
                cards: 1,
                discards: [],
                known: null,
              })),
            },
        );
        break;
    }
  }

  /**
   * Een speler pakt een kaart en speelt er een: die komt groot in het midden en blijft daar liggen tot de
   * volgende kaart, zodat je hem rustig kunt lezen.
   */
  private async flyPlayed(played: PlayedEvent): Promise<boolean> {
    const flights = this.flights();
    if (!flights?.ready()) {
      return false;
    }
    const { seat, card } = played;
    this.announcement.set('');
    const mine = seat === this.mySeatNo();
    const stage = flights.box('stage');
    if (mine) {
      const from = this.sized(flights.own(card));
      this.changeHand((cards) => {
        const index = cards.indexOf(card);
        return cards.filter((_, i) => i !== index);
      });
      this.announcement.set(this.textOf(played));
      const flew = await flights.fly([{ card, from, to: stage }], THROW);
      // `playEvent` haalt hem straks zelf uit je hand.
      this.changeHand((cards) => [...cards, card]);
      return flew;
    }
    await flights.fly(
      [{ card: null, from: this.deckBox(), to: flights.box(`seat-${seat}`) }],
      DRAW,
    );
    this.announcement.set(this.textOf(played));
    return flights.fly([{ card, from: flights.box(`seat-${seat}`), to: stage }], THROW);
  }

  /** Een kaart gaat open van een speler naar de kaarten die voor hem liggen. */
  private async flyAside(seat: number, card: CourtCard): Promise<boolean> {
    const flights = this.flights();
    const from =
      seat === this.mySeatNo()
        ? this.sized(flights?.box('hand'))
        : this.sized(flights?.box(`seat-${seat}`));
    return (
      (await flights?.fly([{ card, from: from ?? null, to: this.playedBox(seat) }], {
        duration: 700,
      })) ?? false
    );
  }

  /** Jouw nieuwe kaart komt van de stapel zodra je aan de beurt bent. */
  private async flyOwnDraw(): Promise<void> {
    const state = this.state();
    const flights = this.flights();
    if (state?.phase !== 'play' || state.turnSeat !== this.mySeatNo() || state.hand.length !== 2) {
      return;
    }
    await flights?.fly(
      [{ card: null, from: this.deckBox(), to: this.sized(flights.box('hand')) }],
      DRAW,
    );
  }

  /** De gespeelde kaarten van een speler; daar is een kaart nog maar klein. */
  private playedBox(seat: number): Box | null {
    const box = this.flights()?.box(`played-${seat}`);
    return box ? { ...box, width: 22, height: 31 } : null;
  }

  private deckBox(): Box | null {
    return this.flights()?.box('deck') ?? null;
  }

  /** De kaarten in je hand zijn soms heel breed; een vliegende kaart is altijd even groot. */
  private sized(box: Box | null | undefined): Box | null {
    return box ? { ...box, ...CARD } : null;
  }

  /** Toont de tussenstand tot de speler verder gaat. Na de laatste ronde blijft de eindstand staan. */
  private async showRound(event: RoundEndedEvent): Promise<void> {
    this.shown.update(
      (table) =>
        table && {
          ...table,
          players: table.players.map((player) => ({
            ...player,
            tokens:
              event.scores.find((score) => score.seat === player.seat)?.total ?? player.tokens,
          })),
        },
    );
    const next = this.feed.pending() > 0;
    this.announcement.set(this.i18n.t('game.hofpost.roundDone', { round: event.round }));
    this.fx.play('coin');
    // Nu wacht het spel op de speler, niet op het afspelen.
    this.playback?.set(!next);
    await this.end.show(event, next);
    this.playback?.set(true);
    afterNextRender(() => this.board()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  private learned(before: Table, after: Table): string {
    const seen = after.players
      .filter(
        ({ seat, known }) =>
          known && known !== before.players.find((player) => player.seat === seat)?.known,
      )
      .map(({ seat, known }) =>
        this.i18n.t('game.hofpost.nowKnown', {
          name: this.nameOf(seat),
          card: this.name(known as CourtCard),
        }),
      );
    const hand =
      after.hand.length > 0 && after.hand.join() !== before.hand.join()
        ? [this.i18n.t('game.hofpost.nowHand', { cards: this.names(after.hand) })]
        : [];
    return [...seen, ...hand].join(' ');
  }

  private change(seat: number, update: (player: PlayerView) => PlayerView): void {
    this.shown.update(
      (table) =>
        table && {
          ...table,
          // Wat je van een ander weet kan intussen veranderd zijn; na het afspelen staat het er weer.
          players: table.players.map((player) =>
            player.seat === seat ? { ...update(player), known: null } : player,
          ),
        },
    );
  }

  private changeHand(update: (hand: readonly CourtCard[]) => readonly CourtCard[]): void {
    this.shown.update((table) => table && { ...table, hand: update(table.hand) });
  }

  /** Wat er gebeurde in een zin, bijvoorbeeld "Anna speelt wachter op jou: baron. Mis." */
  private playedText(event: PlayedEvent): string {
    const me = this.mySeatNo();
    const card = this.name(event.card);
    const you = event.seat === me;
    const name = this.nameOf(event.seat);
    if (event.target === null) {
      return this.i18n.t(you ? 'game.hofpost.event.played.you' : 'game.hofpost.event.played', {
        name,
        card,
      });
    }
    const target =
      event.target === event.seat
        ? this.i18n.t(you ? 'game.hofpost.yourself' : 'game.hofpost.themself')
        : event.target === me
          ? this.i18n.t('game.hofpost.you')
          : this.nameOf(event.target);
    const text = this.i18n.t(
      you ? 'game.hofpost.event.playedOn.you' : 'game.hofpost.event.playedOn',
      { name, card, target },
    );
    const guess = event.guess
      ? ` ${this.i18n.t('game.hofpost.event.guess', { card: this.name(event.guess) })}`
      : '';
    const result = event.result ? ` ${this.i18n.text(`game.hofpost.event.${event.result}`)}` : '';
    return `${text}${guess}${result}`;
  }
}

const EMPTY: Table = { round: 0, players: [], hand: [] };

const NEEDS_TARGET: readonly CourtCard[] = ['guard', 'priest', 'baron', 'king'];

function tableOf(state: HofpostView | undefined): Table {
  return state ? { round: state.round, players: state.players, hand: state.hand } : EMPTY;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
