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
import { CardFlights } from '../cards/card-flights';
import { CardHand } from '../cards/card-hand';
import { cardLabel } from '../cards/card-label';
import { PlayingCard } from '../cards/playing-card';
import { RoundEnd } from '../shared/round-end';
import { RoundNav } from '../shared/round-nav';
import { RoundScore, RoundSummary } from '../shared/round-summary';

interface PlayedCard {
  readonly seat: number;
  readonly card: string;
}

interface Trick {
  /** Wie de slag pakte. */
  readonly seat: number;
  readonly points: number;
  readonly cards: readonly PlayedCard[];
}

/** De kijk op het spel, zoals `SmallHearts::view()` op de server hem geeft. */
export interface KleinHartenjagenView {
  readonly round: number;
  readonly phase: 'play' | 'pit' | 'over';
  readonly settings: {
    readonly end: string;
    readonly countdown: 'on' | 'off';
    readonly zero: 'exact' | 'past';
    readonly pit: 'others-15' | 'choose';
    readonly firstTrick: 'free' | 'no-penalty-cards';
  };
  /** Op de terugweg: strafpunten gaan van je totaal af. */
  readonly down: boolean;
  readonly dealerSeat: number;
  readonly turnSeat: number | null;
  readonly players: readonly {
    readonly seat: number;
    readonly points: number;
    readonly roundPoints: number;
    readonly cards: number;
  }[];
  readonly hand: readonly string[];
  readonly legal: readonly string[];
  readonly trick: readonly PlayedCard[];
  readonly lastTrick: Trick | null;
}

/** Wat er op tafel ligt. Tijdens het afspelen loopt de view daarop voor. */
interface Table {
  readonly round: number;
  /** Of de punten in deze ronde eraf gaan. */
  readonly down: boolean;
  readonly trick: readonly PlayedCard[];
  /** De winnaar van een volle slag, vlak voor die van tafel gaat. */
  readonly winner: number | null;
  readonly points: ReadonlyMap<number, number>;
  readonly roundPoints: ReadonlyMap<number, number>;
}

const PLAY_MS = 650;
const TRICK_MS = 1400;
const PIT_MS = 2200;
/** Na een vlucht heb je de kaart al zien komen. */
const AFTER_FLIGHT_MS = 200;
/** Een kaart spelen, en een slag die in één veeg naar de winnaar gaat. */
const THROW = { duration: 480 };
const SWEEP = { duration: 460, stagger: 55 };
/** Vanaf zoveel strafpunten in een slag is het echt raak. */
const BIG_TRICK = 5;

/** De plekken aan tafel, met de klok mee vanaf jou. */
type Place = 'me' | 'left' | 'top' | 'right';
const PLACES: Readonly<Record<number, readonly Place[]>> = {
  2: ['me', 'top'],
  3: ['me', 'left', 'right'],
};
const ALL_PLACES: readonly Place[] = ['me', 'left', 'top', 'right'];

/** De tafel van Klein Hartenjagen. Kaarten worden een voor een afgespeeld uit de zetlog. */
@Component({
  selector: 'dg-klein-hartenjagen',
  imports: [
    Avatar,
    BigMoment,
    CardBackFan,
    CardFlights,
    CardHand,
    PlayingCard,
    RoundNav,
    RoundSummary,
  ],
  styleUrl: './klein-hartenjagen.scss',
  template: `
    @if (state(); as state) {
      <div class="harten" [class.harten--summary]="points()">
        <dg-card-flights />
        <p class="harten__meta">{{ metaText() }}</p>
        <div class="table" [class.table--three]="players().length === 3">
          <ul class="players" [attr.aria-label]="i18n.t('game.klein-hartenjagen.players')">
            @for (player of players(); track player.seat) {
              <li
                class="player"
                [attr.data-place]="player.place"
                [class.player--me]="player.me"
                [class.player--turn]="player.turn"
                [class.player--winner]="player.winner"
                [attr.aria-current]="player.turn ? 'true' : null"
              >
                <span class="player__face" [attr.data-spot]="'player-' + player.seat">
                  <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                </span>
                <span class="player__name">{{ player.name }}</span>
                <span class="player__points">
                  {{ player.points }}
                  <span class="player__round" aria-hidden="true">{{ player.round }}</span>
                </span>
                <dg-card-back-fan [attr.data-spot]="'seat-' + player.seat" [count]="player.cards" />
                <span class="sr-only">{{
                  i18n.t('game.klein-hartenjagen.thisRound', { points: player.signed })
                }}</span>
                @if (player.winner && gain() > 0) {
                  <span class="player__gain" aria-hidden="true">+{{ gain() }}</span>
                }
              </li>
            }
          </ul>
          @if (!points()) {
            <div
              #trickArea
              class="trick"
              role="group"
              tabindex="-1"
              [attr.aria-label]="i18n.t('game.klein-hartenjagen.trick')"
            >
              @for (played of table().trick; track played.card) {
                <div
                  class="trick__card"
                  [attr.data-place]="placeOf(played.seat)"
                  [class.trick__card--winner]="table().winner === played.seat"
                  [class.trick__card--beaten]="
                    table().winner !== null && table().winner !== played.seat
                  "
                >
                  <dg-card
                    [attr.data-spot]="'trick-' + played.card"
                    [style.visibility]="arriving() === played.card ? 'hidden' : null"
                    [card]="played.card"
                  />
                  <span class="trick__name">{{ nameOf(played.seat) }}</span>
                </div>
              } @empty {
                <p class="trick__empty">{{ emptyText() }}</p>
              }
            </div>
          }
          @if (moment(); as moment) {
            <dg-big-moment [moment]="moment" [seats]="seats()" />
          }
        </div>

        <div class="prompt">
          <p
            class="harten__message"
            [class.harten__message--button]="playText() !== ''"
            aria-live="polite"
          >
            {{ message() }}
          </p>
          @if (playText(); as text) {
            <button
              type="button"
              class="button button--big button--wide"
              (click)="play(selected()!)"
            >
              {{ text }}
            </button>
          }
        </div>

        @if (points(); as summary) {
          <dg-round-summary
            class="harten__summary"
            [caption]="i18n.t('game.klein-hartenjagen.roundDone', { round: summary.round })"
            [scores]="summary.scores"
            [seats]="seats()"
          >
            @if (summary.turned) {
              <p class="harten__turned">{{ i18n.t('game.klein-hartenjagen.turned') }}</p>
            }
          </dg-round-summary>
        } @else if (!summary()) {
          @if (choosingPit()) {
            <div class="pit">
              <button
                type="button"
                class="button"
                [disabled]="!myTurn()"
                [class.pit__option--selected]="pitChoice() === 'others'"
                [attr.aria-pressed]="pitChoice() === 'others'"
                (click)="choosePit('others')"
              >
                {{ i18n.t('game.klein-hartenjagen.pit.others') }}
              </button>
              <button
                type="button"
                class="button"
                [disabled]="!myTurn()"
                [class.pit__option--selected]="pitChoice() === 'self'"
                [attr.aria-pressed]="pitChoice() === 'self'"
                (click)="choosePit('self')"
              >
                {{ i18n.t('game.klein-hartenjagen.pit.self') }}
              </button>
            </div>
          }

          <dg-card-hand
            class="harten__hand"
            [class.harten__hand--many]="state.hand.length > 8"
            data-spot="hand"
            [attr.aria-label]="i18n.t('game.klein-hartenjagen.hand')"
            [cards]="hideHand() ? [] : state.hand"
            [selected]="selected()"
            [playable]="canPlay() ? state.legal : null"
            [disabled]="!canPlay()"
            (pick)="play($event)"
          />
        }

        @if (summary()) {
          <dg-round-nav
            class="harten__nav"
            [cards]="end.cards()"
            [next]="end.next()"
            [hands]="false"
            (toggled)="end.toggle()"
            (proceed)="end.proceed()"
          />
        }

        <div class="harten__extra">
          @if (lastTrick(); as last) {
            <details class="harten__more">
              <summary>{{ i18n.t('game.klein-hartenjagen.lastTrick') }}</summary>
              <p>{{ last }}</p>
            </details>
          }
          <details class="harten__more">
            <summary>{{ i18n.t('game.klein-hartenjagen.help') }}</summary>
            @for (line of help(); track line) {
              <p>{{ line }}</p>
            }
          </details>
        </div>
      </div>
    }
  `,
})
export class KleinHartenjagen {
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

  private readonly tableElement = viewChild<ElementRef<HTMLElement>>('trickArea');
  private readonly flights = viewChild(CardFlights);
  /** De kaart die nog onderweg is naar de tafel. */
  protected readonly arriving = signal<string | null>(null);
  /** De punten van de slag die net gepakt is. */
  protected readonly gain = signal(0);
  protected readonly moment = signal<Moment | null>(null);
  private readonly fx = inject(Fx);
  private readonly injector = inject(Injector);
  private readonly playback = inject(GamePlayback, { optional: true });
  private readonly feed = new GameEventFeed(logEvents((event) => this.textOf(event)));
  private destroyed = false;

  protected readonly state = computed(() => this.view() as KleinHartenjagenView | undefined);

  // Het afspelen van de zetlog. `remembered` is het beeld van voor de nieuwe gebeurtenissen.
  private readonly shown = signal<Table | null>(null);
  private remembered: Table = emptyTable();
  private readonly announcement = signal('');
  /** De view heeft de nieuwe hand al terwijl de vorige ronde nog afgespeeld wordt. */
  protected readonly hideHand = signal(false);
  /** Eerst de laatste slag op tafel, dan de tussenstand, tot de speler verdergaat. */
  protected readonly end = new RoundEnd<{
    readonly round: number;
    readonly turned: boolean;
    readonly scores: readonly RoundScore[];
  }>();
  /** De laatste volle slag, om na de ronde nog eens te bekijken. */
  private lastFull: Pick<Table, 'trick' | 'winner'> = { trick: [], winner: null };

  /** De tussenstand, of na de laatste ronde de eindstand. */
  protected readonly summary = computed(() => {
    const scores = this.end.round();
    if (scores || this.shown() || this.state()?.phase !== 'over') {
      return scores;
    }
    const last = this.events()
      .filter((event) => event.type === 'roundEnded')
      .at(-1);
    return last
      ? {
          round: last['round'] as number,
          turned: false,
          scores: last['scores'] as readonly RoundScore[],
        }
      : null;
  });
  /** De stand, als die in beeld is in plaats van de tafel. */
  protected readonly points = computed(() => (this.end.cards() ? null : this.summary()));

  protected readonly table = computed(() => this.shown() ?? this.tableOf(this.state()));

  protected readonly players = computed(() => {
    const table = this.table();
    return (this.state()?.players ?? []).map(({ seat, cards }) => {
      const roundPoints = table.roundPoints.get(seat) ?? 0;
      return {
        seat,
        name: this.nameOf(seat),
        bot: this.seats().find((other) => other.seatNo === seat)?.kind === 'bot',
        place: this.placeOf(seat),
        winner: table.winner === seat,
        me: seat === this.mySeatNo(),
        turn: !this.shown() && this.state()?.turnSeat === seat,
        points: table.points.get(seat) ?? 0,
        cards: this.cardsLeft(seat, cards),
        signed: table.down && roundPoints > 0 ? `−${roundPoints}` : `${roundPoints}`,
        round: roundPoints === 0 ? '' : `${table.down ? '−' : '+'}${roundPoints}`,
      };
    });
  });

  protected readonly myTurn = computed(
    () => !this.disabled() && !this.shown() && this.activeSeats().includes(this.mySeatNo()),
  );
  protected readonly canPlay = computed(() => this.myTurn() && this.state()?.phase === 'play');
  /** Ook waar terwijl je keuze onderweg is, zodat de knoppen blijven staan. */
  protected readonly choosingPit = computed(
    () =>
      !this.shown() && this.state()?.phase === 'pit' && this.state()?.turnSeat === this.mySeatNo(),
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() =>
    JSON.stringify([this.state()?.hand, this.state()?.trick, this.state()?.round]),
  );
  protected readonly selected = linkedSignal<string, string | null>({
    source: this.position,
    computation: () => null,
  });

  protected readonly pitChoice = linkedSignal<string, 'others' | 'self' | null>({
    source: this.position,
    computation: () => null,
  });

  protected readonly metaText = computed(() => {
    const state = this.state();
    const { round, down } = this.table();
    return state
      ? this.i18n.t(down ? 'game.klein-hartenjagen.meta.down' : 'game.klein-hartenjagen.meta.up', {
          round,
          end: state.settings.end,
        })
      : '';
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.end.cards() && this.summary()) {
      return this.i18n.t('summary.lastTrick');
    }
    if (this.shown()) {
      return this.announcement();
    }
    if (!state) {
      return '';
    }
    if (state.phase === 'over') {
      return this.i18n.t('game.klein-hartenjagen.roundDone', { round: state.round });
    }
    if (state.phase === 'pit') {
      const option = this.pitChoice();
      if (option !== null && this.choosingPit()) {
        return this.i18n.t(
          option === 'others'
            ? 'game.klein-hartenjagen.pit.confirm.others'
            : 'game.klein-hartenjagen.pit.confirm.self',
        );
      }
      return this.choosingPit()
        ? this.i18n.t('game.klein-hartenjagen.pit.you')
        : this.i18n.t('game.klein-hartenjagen.pit.choosing', {
            name: this.nameOf(state.turnSeat ?? -1),
          });
    }
    if (state.turnSeat !== this.mySeatNo()) {
      return '';
    }
    const selected = this.selected();
    if (selected !== null) {
      return this.i18n.t('game.klein-hartenjagen.confirm', {
        card: cardLabel(this.i18n, selected),
      });
    }
    if (state.trick.length === 0) {
      return state.legal.length < state.hand.length
        ? this.i18n.t('game.klein-hartenjagen.lead.first')
        : this.i18n.t('game.klein-hartenjagen.lead');
    }
    const suit = state.trick[0].card[0];
    const name = this.i18n.text(`cards.suit.${suit}`);
    const suited = state.hand.filter((card) => card[0] === suit);
    if (suited.length > 0) {
      return state.legal.length < suited.length
        ? this.i18n.t('game.klein-hartenjagen.follow.first', { suit: name })
        : this.i18n.t('game.klein-hartenjagen.follow', { suit: name });
    }
    return state.legal.length < state.hand.length
      ? this.i18n.t('game.klein-hartenjagen.discard.first', { suit: name })
      : this.i18n.t('game.klein-hartenjagen.discard', { suit: name });
  });

  /** De tekst op de grote knop zodra er een kaart gekozen is. */
  protected readonly playText = computed(() => {
    const card = this.selected();
    return this.canPlay() && card !== null
      ? this.i18n.t('game.klein-hartenjagen.play', { card: cardLabel(this.i18n, card) })
      : '';
  });

  protected readonly emptyText = computed(() => {
    const state = this.state();
    return !this.shown() && state?.phase === 'play' && state.turnSeat !== null
      ? state.turnSeat === this.mySeatNo()
        ? this.i18n.t('game.klein-hartenjagen.empty.you')
        : this.i18n.t('game.klein-hartenjagen.empty.other', { name: this.nameOf(state.turnSeat) })
      : '';
  });

  /** De vorige slag in woorden, bijvoorbeeld om te zien wie een kleur niet had. */
  protected readonly lastTrick = computed(() => {
    const last = this.state()?.lastTrick;
    if (!last || this.shown()) {
      return null;
    }
    const cards = last.cards
      .map(({ seat, card }) => `${this.nameOf(seat)}: ${cardLabel(this.i18n, card)}`)
      .join(', ');
    return `${cards}. ${this.takenText(last)}`;
  });

  protected readonly help = computed(() => {
    const settings = this.state()?.settings;
    if (!settings) {
      return [];
    }
    return [
      this.i18n.t('game.klein-hartenjagen.help.trick'),
      this.i18n.t('game.klein-hartenjagen.help.points'),
      settings.pit === 'choose'
        ? this.i18n.t('game.klein-hartenjagen.help.pit.choose')
        : this.i18n.t('game.klein-hartenjagen.help.pit.others'),
      ...(settings.firstTrick === 'free'
        ? []
        : [this.i18n.t('game.klein-hartenjagen.help.firstTrick')]),
      settings.countdown === 'off'
        ? this.i18n.t('game.klein-hartenjagen.help.end', { end: settings.end })
        : settings.zero === 'exact'
          ? this.i18n.t('game.klein-hartenjagen.help.down.exact', { end: settings.end })
          : this.i18n.t('game.klein-hartenjagen.help.down.past', { end: settings.end }),
    ];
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
          this.remembered = this.tableOf(this.state());
        } else if (this.feed.pending() > 0 && !this.shown()) {
          void this.playQueue();
        } else if (this.feed.queue().some(({ type }) => type === 'dealt')) {
          // Er is al nieuw gedeeld terwijl de vorige ronde nog afgespeeld wordt.
          this.hideHand.set(true);
        }
      });
    });
  }

  protected async play(card: string): Promise<void> {
    if (!this.canPlay() || !this.state()?.legal.includes(card)) {
      return;
    }
    if (this.selected() !== card) {
      this.selected.set(card);
      return;
    }
    await this.send({ type: 'play', card }, () => this.selected() === card);
  }

  protected async choosePit(option: 'others' | 'self'): Promise<void> {
    if (this.myTurn() && this.pitChoice() !== option) {
      this.pitChoice.set(option);
    } else if (this.myTurn()) {
      await this.send({ type: 'pit', option }, () => this.choosingPit());
    }
  }

  /** Waar een speler zit, met de klok mee vanaf jou. */
  protected placeOf(seat: number): Place {
    const order = (this.state()?.players ?? []).map((player) => player.seat);
    const mine = Math.max(0, order.indexOf(this.mySeatNo()));
    const places = PLACES[order.length] ?? ALL_PLACES;
    return places[(order.indexOf(seat) - mine + order.length) % order.length] ?? 'me';
  }

  protected nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  /** Stuurt een zet. Mislukt hij, dan staat de keuze er nog en gaat de focus daarnaar terug. */
  private async send(move: unknown, failed: () => boolean): Promise<void> {
    const button = document.activeElement as HTMLElement | null;
    this.flights()?.remember();
    await this.submit()(move);
    afterNextRender(
      () =>
        (failed() ? button : this.tableElement()?.nativeElement)?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  private takenText({ seat, points }: { seat: number; points: number }): string {
    const params = { name: this.nameOf(seat), points };
    if (seat === this.mySeatNo()) {
      return points > 0
        ? this.i18n.t('game.klein-hartenjagen.took.you', params)
        : this.i18n.t('game.klein-hartenjagen.tookNone.you');
    }
    return points > 0
      ? this.i18n.t('game.klein-hartenjagen.took.other', params)
      : this.i18n.t('game.klein-hartenjagen.tookNone.other', params);
  }

  private tableOf(state: KleinHartenjagenView | undefined): Table {
    return state
      ? {
          round: state.round,
          down: state.down,
          // Na afloop blijft de laatste slag liggen.
          trick: state.phase === 'over' ? (state.lastTrick?.cards ?? []) : state.trick,
          winner: state.phase === 'over' ? (state.lastTrick?.seat ?? null) : null,
          points: new Map(state.players.map((player) => [player.seat, player.points])),
          // Na afloop zitten de punten van de ronde al in het totaal.
          roundPoints: new Map(
            state.players.map((player) => [
              player.seat,
              state.phase === 'over' ? 0 : player.roundPoints,
            ]),
          ),
        }
      : emptyTable();
  }

  private async playQueue(): Promise<void> {
    this.playback?.set(true);
    this.shown.set(this.remembered);
    for (let event = this.feed.take(); event; event = this.feed.take()) {
      this.hideHand.set([event, ...this.feed.queue()].some(({ type }) => type === 'dealt'));
      await this.playEvent(event);
      if (this.destroyed) {
        return;
      }
    }
    this.announcement.set('');
    this.hideHand.set(false);
    this.shown.set(null);
    this.remembered = this.tableOf(this.state());
    this.playback?.set(false);
  }

  /** Hoeveel kaarten iemand nu nog heeft: de view telt kaarten al mee die nog gespeeld gaan worden. */
  private cardsLeft(seat: number, now: number): number {
    // Na de laatste slag is iedereen los, ook als de bots intussen al aan de nieuwe ronde begonnen.
    if (this.end.round()) {
      return 0;
    }
    const queue = this.feed.queue();
    const end = queue.findIndex((event) => event.type === 'roundEnded');
    const plays = (end < 0 ? queue : queue.slice(0, end)).filter(
      (event) => event.type === 'played' && event['seat'] === seat,
    ).length;
    return (end < 0 && !this.hideHand() ? now : 0) + plays;
  }

  /** De melding bij een gebeurtenis, ook voor het log. */
  private textOf(event: GameEvent): string {
    switch (event.type) {
      case 'played': {
        const { seat, card } = event as GameEvent & PlayedCard;
        return this.i18n.t('game.klein-hartenjagen.played', {
          name: this.nameOf(seat),
          card: cardLabel(this.i18n, card),
        });
      }
      case 'trick':
        return this.takenText(event as GameEvent & Trick);
      case 'pit':
        return this.i18n.t('game.klein-hartenjagen.pit', {
          name: this.nameOf(event['seat'] as number),
        });
      case 'roundEnded':
        return `${this.i18n.t('game.klein-hartenjagen.roundDone', { round: event['round'] as number })}: ${(
          event['scores'] as readonly RoundScore[]
        )
          .map((score) => `${this.nameOf(score.seat)} ${score.total}`)
          .join(', ')}`;
      default:
        return '';
    }
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const table = this.shown() ?? emptyTable();
    switch (event.type) {
      case 'played': {
        const { seat, card } = event as GameEvent & PlayedCard;
        const flights = this.flights();
        const flying = flights?.ready() ?? false;
        this.arriving.set(flying ? card : null);
        // Zonder vlucht gaat de vorige slag pas van tafel als de volgende begint.
        this.shown.set({
          ...table,
          trick: table.winner === null ? [...table.trick, { seat, card }] : [{ seat, card }],
          winner: null,
        });
        this.announcement.set(this.textOf(event));
        if (flights && flying) {
          const from = seat === this.mySeatNo() ? flights.own(card) : flights.box(`seat-${seat}`);
          await flights.rendered();
          await flights.fly([{ card, from, to: flights.box(`trick-${card}`) }], THROW);
          this.arriving.set(null);
        }
        this.fx.play('card');
        await sleep(flying ? AFTER_FLIGHT_MS : PLAY_MS);
        break;
      }
      case 'trick': {
        const { seat, points } = event as GameEvent & Trick;
        const roundPoints = new Map(table.roundPoints);
        roundPoints.set(seat, (roundPoints.get(seat) ?? 0) + points);
        this.lastFull = { trick: table.trick, winner: seat };
        this.shown.set({ ...table, winner: seat, roundPoints });
        this.announcement.set(this.takenText({ seat, points }));
        this.gain.set(points);
        this.fx.play(points >= BIG_TRICK ? 'boom' : points > 0 ? 'bad' : 'pop');
        await sleep(TRICK_MS);
        if (this.flights()?.ready() === true) {
          await this.collect(seat);
        }
        break;
      }
      case 'pit':
        this.announcement.set(this.textOf(event));
        this.fx.play('magic');
        this.moment.set({
          tone: 'gold',
          title: this.i18n.t('game.klein-hartenjagen.pit.title'),
          sub: this.textOf(event),
          seat: event['seat'] as number,
        });
        await sleep(PIT_MS);
        this.moment.set(null);
        break;
      case 'roundEnded':
        await this.showRound(event);
        break;
      case 'dealt':
        this.shown.set({ ...table, round: event['round'] as number, trick: [], winner: null });
        break;
    }
  }

  /** De winnaar raapt de slag: de kaarten vliegen een voor een naar zijn plek. */
  private async collect(seat: number): Promise<void> {
    const flights = this.flights();
    const table = this.shown();
    if (!flights?.ready() || !table) {
      return;
    }
    const to = flights.box(`player-${seat}`);
    const list = table.trick.map(({ card }) => ({ card, from: flights.box(`trick-${card}`), to }));
    this.shown.set({ ...table, trick: [], winner: null });
    await flights.fly(list, SWEEP);
  }

  /** Toont de tussenstand tot de speler verder gaat. Na de laatste ronde toont het speelscherm de uitslag. */
  private async showRound(event: GameEvent): Promise<void> {
    const scores = event['scores'] as readonly RoundScore[];
    const round = event['round'] as number;
    const turned = event['turned'] === true;
    this.shown.update((table) => ({
      round,
      down: table?.down ?? false,
      ...this.lastFull,
      points: new Map(scores.map((score) => [score.seat, score.total])),
      roundPoints: new Map(),
    }));
    this.gain.set(0);
    const next = this.feed.pending() > 0;
    this.announcement.set(this.i18n.t('game.klein-hartenjagen.roundDone', { round }));
    // Nu wacht het spel op de speler, niet op het afspelen.
    this.playback?.set(!next);
    await this.end.show({ round, turned, scores }, next);
    this.playback?.set(true);
    if (!next) {
      return;
    }
    this.shown.update(
      (table) => table && { ...table, trick: [], winner: null, down: table.down || turned },
    );
    afterNextRender(() => this.tableElement()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}

function emptyTable(): Table {
  return {
    round: 0,
    down: false,
    trick: [],
    winner: null,
    points: new Map(),
    roundPoints: new Map(),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
