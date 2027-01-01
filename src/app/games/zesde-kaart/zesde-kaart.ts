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
import { CardFan, FanCard } from '../cards/card-fan';
import { Box, CardFlights } from '../cards/card-flights';
import { RoundEnd } from '../shared/round-end';
import { RoundNav } from '../shared/round-nav';
import { RoundScore, RoundSummary } from '../shared/round-summary';
import { NumberCard, pointsOf, sumPoints } from './number-card';

interface PlayedCard {
  readonly seat: number;
  readonly card: number;
}

/** De kijk op het spel, zoals `SixthCard::view()` op de server hem geeft. */
export interface ZesdeKaartView {
  readonly round: number;
  readonly end: string;
  readonly phase: 'choose' | 'takeRow' | 'over';
  readonly rows: readonly (readonly number[])[];
  readonly players: readonly {
    readonly seat: number;
    readonly points: number;
    readonly roundPoints: number;
    readonly chosen: boolean;
  }[];
  readonly hand: readonly number[];
  readonly yourChoice: number | null;
  /** Onthulde kaarten die nog niet aangelegd zijn, omdat iemand een rij moet kiezen. */
  readonly queue: readonly PlayedCard[];
}

interface RevealedEvent extends GameEvent {
  readonly cards: readonly PlayedCard[];
}

interface PlacedEvent extends GameEvent, PlayedCard {
  readonly row: number;
  /** Meer dan 0: de speler pakte de rij die er lag. */
  readonly points: number;
  readonly total: number;
  readonly rows: readonly (readonly number[])[];
}

/** Wat er tijdens het afspelen op tafel ligt; de view loopt dan al voor. */
interface Shown {
  readonly rows: readonly (readonly number[])[];
  /** De onthulde kaarten van deze beurt. */
  readonly cards: readonly PlayedCard[];
  /** Hoeveel daarvan al aangelegd zijn. */
  readonly placed: number;
  readonly points: ReadonlyMap<number, number>;
}

const REVEAL_MS = 1200;
const PLACE_MS = 700;
/** Met veel spelers gaat het aanleggen wat sneller. */
const PLACE_FAST_MS = 450;
const TAKE_MS = 1600;
/** Aanleggen is een klein stukje, en er volgen er vaak een paar; dat gaat sneller dan spelen. */
const SLIDE_MS = 420;
/** Wie een rij pakt: de kaarten vliegen kort na elkaar naar hem toe. */
const SWEEP = { duration: 520, stagger: 70 };
/** Zo lang schudt de rij voordat hij gepakt wordt. */
const ALARM_MS = 420;

/**
 * Het bord van Zesde kaart. Iedereen kiest tegelijk een kaart; daarna worden de kaarten een voor een
 * aangelegd, afgespeeld uit de zetlog.
 */
@Component({
  selector: 'dg-zesde-kaart',
  imports: [
    Avatar,
    BigMoment,
    CardBackFan,
    CardFan,
    CardFlights,
    FanCard,
    NumberCard,
    RoundNav,
    RoundSummary,
  ],
  styleUrl: './zesde-kaart.scss',
  template: `
    @if (state(); as state) {
      <div class="zesde" [class.zesde--over]="points()">
        <dg-card-flights>
          <ng-template let-card><dg-number-card [card]="card" /></ng-template>
        </dg-card-flights>
        <ul
          class="players"
          [style.--cols]="columns()"
          [attr.aria-label]="i18n.t('game.zesde-kaart.players')"
        >
          @for (player of players(); track player.seat) {
            <li
              class="player"
              [class.player--me]="player.me"
              [class.player--hit]="moment()?.seat === player.seat"
            >
              <span class="player__face" [attr.data-spot]="'seat-' + player.seat">
                <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                @if (player.chosen) {
                  <span class="player__chosen" aria-hidden="true">✓</span>
                }
              </span>
              <span class="player__score"
                ><span class="player__points">{{ player.points }}</span></span
              >
              <span class="player__name">{{ player.name }}</span>
              <!-- Iedereen heeft evenveel kaarten: alleen voor wie de tafel niet ziet. -->
              <dg-card-back-fan class="sr-only" [count]="player.cards" [showCount]="false" />
              @if (player.chosen) {
                <span class="sr-only">{{ i18n.t('game.zesde-kaart.hasChosen') }}</span>
              }
            </li>
          }
        </ul>

        <div
          #board
          class="rows"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.zesde-kaart.rows')"
        >
          @for (row of rows(); track $index) {
            @let rowNo = $index;
            <div
              class="row"
              [attr.data-spot]="'row-' + rowNo"
              [class.row--picked]="pickedRow() === rowNo"
              [class.row--changed]="changedRow() === rowNo"
              [class.row--full]="row.length === 5"
              [class.row--taken]="takenRow() === rowNo"
            >
              @for (card of row; track card) {
                <dg-number-card
                  class="slot"
                  [attr.data-spot]="'slot-' + card"
                  [style.visibility]="arriving().has(card) ? 'hidden' : null"
                  [class.slot--new]="card === current()"
                  [card]="card"
                />
              }
              @for (slot of emptySlots(row); track slot) {
                <span class="slot slot--empty" [class.slot--edge]="$last"></span>
              }
              <span class="row__end" aria-hidden="true">{{ cost(row) }}</span>
              @if (takingRow()) {
                <button
                  type="button"
                  class="row__take"
                  [disabled]="!mustTakeRow()"
                  [attr.aria-pressed]="pickedRow() === rowNo"
                  [attr.aria-label]="rowLabel(rowNo)"
                  (click)="chooseRow(rowNo)"
                ></button>
              } @else {
                <span class="sr-only">{{ rowLabel(rowNo) }}</span>
              }
            </div>
          }
          @if (moment(); as moment) {
            <dg-big-moment [moment]="moment" [seats]="seats()" />
          }
        </div>

        <div class="prompt">
          <p
            class="zesde__message"
            [class.zesde__message--button]="playable() !== ''"
            aria-live="polite"
          >
            {{ message() }}
            <span class="sr-only">{{ detail() }}</span>
          </p>
          @if (playable(); as text) {
            <button type="button" class="button button--big button--wide" (click)="playSelected()">
              {{ text }}
            </button>
          }
        </div>

        @if (points(); as summary) {
          <dg-round-summary
            class="summary"
            [caption]="i18n.t('game.zesde-kaart.roundDone', { round: summary.round })"
            [scores]="summary.scores"
            [seats]="seats()"
          />
        } @else if (revealed().length > 0) {
          <ul
            class="revealed"
            [class.revealed--many]="revealed().length > 5"
            [style.--cols]="revealed().length > 5 ? 5 : revealed().length"
            [style.--face-h]="revealed().length > 5 ? '6.5dvh' : '13dvh'"
            [attr.aria-label]="i18n.t('game.zesde-kaart.revealed')"
          >
            @for (played of revealed(); track played.card) {
              <li
                class="revealed__card"
                [class.revealed__card--placed]="played.placed"
                [class.revealed__card--next]="played.next"
                [class.revealed__card--current]="played.card === current()"
              >
                <dg-number-card
                  class="revealed__face"
                  [attr.data-spot]="'revealed-' + played.card"
                  [style.visibility]="arriving().has(played.card) ? 'hidden' : null"
                  [card]="played.card"
                />
                <span class="sr-only">{{ played.card }}</span>
                <span class="revealed__name">{{ nameOf(played.seat) }}</span>
              </li>
            }
          </ul>
        } @else if (state.phase !== 'over') {
          @if (state.queue.length > 0) {
            <ul class="queue" [attr.aria-label]="i18n.t('game.zesde-kaart.queue')">
              @for (played of state.queue; track played.card) {
                <li>
                  <dg-number-card [card]="played.card" />
                  <span class="sr-only">{{ nameOf(played.seat) }}: {{ played.card }}</span>
                </li>
              }
            </ul>
          }
          <div
            class="hand"
            data-spot="hand"
            [class.hand--waiting]="state.queue.length > 0"
            role="group"
            [attr.aria-label]="i18n.t('game.zesde-kaart.hand')"
          >
            <dg-card-fan [count]="state.hand.length">
              @for (card of state.hand; track card) {
                <button
                  type="button"
                  class="hand__card"
                  [dgFanCard]="$index"
                  [style.--i]="$index"
                  [dimmed]="state.yourChoice !== null && state.yourChoice !== card"
                  [attr.data-card]="card"
                  [lifted]="selected() === card || state.yourChoice === card"
                  [disabled]="!canChoose()"
                  [attr.aria-pressed]="selected() === card || state.yourChoice === card"
                  [attr.aria-label]="cardLabel(card)"
                  (click)="chooseCard(card)"
                >
                  <dg-number-card [card]="card" />
                </button>
              }
            </dg-card-fan>
          </div>
        }

        @if (summary()) {
          <dg-round-nav
            class="zesde__nav"
            [cards]="end.cards()"
            [next]="end.next()"
            [hands]="false"
            (toggled)="end.toggle()"
            (proceed)="end.proceed()"
          />
        }

        <details class="zesde__help">
          <summary>{{ i18n.t('game.zesde-kaart.help') }}</summary>
          <p>{{ i18n.t('game.zesde-kaart.help.place') }}</p>
          <p>{{ i18n.t('game.zesde-kaart.help.take') }}</p>
          <p>{{ i18n.t('game.zesde-kaart.help.points') }}</p>
          <p>{{ endText() }}</p>
        </details>
      </div>
    }
  `,
})
export class ZesdeKaart {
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
  /** Kaarten die nog onderweg zijn naar hun plek. */
  protected readonly arriving = signal<ReadonlySet<number>>(new Set());
  private readonly injector = inject(Injector);
  private readonly playback = inject(GamePlayback, { optional: true });
  private readonly feed = new GameEventFeed(logEvents((event) => this.textOf(event)));
  private destroyed = false;

  protected readonly state = computed(() => this.view() as ZesdeKaartView | undefined);

  // Het afspelen van de zetlog.
  private readonly shown = signal<Shown | null>(null);
  private readonly announcement = signal('');
  /** Aanvulling voor schermlezers: wie welke kaart speelde. */
  protected readonly detail = signal('');
  /** De kaart die net aangelegd is, en de rij waar dat gebeurde. */
  protected readonly current = signal<number | null>(null);
  protected readonly changedRow = signal<number | null>(null);
  /** De rij die zo gepakt wordt: hij schudt even. */
  protected readonly takenRow = signal<number | null>(null);
  /** Iemand pakt een rij: groot in beeld. */
  protected readonly moment = signal<Moment | null>(null);
  private readonly fx = inject(Fx);
  /** Eerst de rijen zoals ze eindigden, dan de tussenstand, tot de speler verdergaat. */
  protected readonly end = new RoundEnd<{ round: number; scores: readonly RoundScore[] }>();

  protected readonly rows = computed(() => this.shown()?.rows ?? this.state()?.rows ?? []);

  protected readonly players = computed(() => {
    const shown = this.shown();
    return (this.state()?.players ?? []).map((player) => ({
      seat: player.seat,
      name: this.nameOf(player.seat),
      bot: this.seats().find((seat) => seat.seatNo === player.seat)?.kind === 'bot',
      me: player.seat === this.mySeatNo(),
      points: shown?.points.get(player.seat) ?? player.points,
      // Iedereen heeft evenveel kaarten; een gekozen kaart ligt al dicht op tafel.
      cards: this.cardsLeft() - Number(!shown && this.state()?.phase === 'choose' && player.chosen),
      chosen: !shown && this.state()?.phase === 'choose' && player.chosen,
    }));
  });

  /** De onthulde kaarten tijdens het afspelen. */
  protected readonly revealed = computed(() => {
    const shown = this.shown();
    return (
      shown?.cards.map((card, index) => ({
        ...card,
        placed: index < shown.placed,
        next: index === shown.placed,
      })) ?? []
    );
  });
  protected readonly columns = computed(() => {
    const count = this.players().length;
    return count > 5 ? Math.ceil(count / 2) : count;
  });

  /** De tussenstand na een ronde, of de eindstand. */
  protected readonly summary = computed(() => {
    const scores = this.end.round();
    const state = this.state();
    if (scores) {
      return scores;
    }
    return state?.phase === 'over' && !this.shown()
      ? {
          round: state.round,
          scores: state.players.map((player) => ({
            seat: player.seat,
            round: player.roundPoints,
            total: player.points,
          })),
        }
      : null;
  });

  /** De stand, als die in beeld is in plaats van alleen de tafel. */
  protected readonly points = computed(() => (this.end.cards() ? null : this.summary()));

  private readonly myTurn = computed(
    () => !this.disabled() && !this.shown() && this.activeSeats().includes(this.mySeatNo()),
  );
  protected readonly canChoose = computed(() => this.myTurn() && this.state()?.phase === 'choose');
  /** Jij moet een rij kiezen; ook waar terwijl je keuze onderweg is, zodat de knoppen blijven staan. */
  protected readonly takingRow = computed(
    () =>
      !this.shown() &&
      this.state()?.phase === 'takeRow' &&
      this.state()?.queue[0]?.seat === this.mySeatNo(),
  );
  protected readonly mustTakeRow = computed(
    () => this.myTurn() && this.state()?.phase === 'takeRow',
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() =>
    JSON.stringify([this.state()?.phase, this.state()?.hand, this.state()?.rows]),
  );
  protected readonly selected = linkedSignal<string, number | null>({
    source: this.position,
    computation: () => null,
  });
  protected readonly pickedRow = linkedSignal<string, number | null>({
    source: this.position,
    computation: () => null,
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.shown()) {
      return this.announcement();
    }
    if (!state || state.phase === 'over') {
      return '';
    }
    if (state.phase === 'takeRow') {
      const { seat, card } = state.queue[0];
      if (seat !== this.mySeatNo()) {
        return this.i18n.t('game.zesde-kaart.tooLow.other', { name: this.nameOf(seat), card });
      }
      const row = this.pickedRow();
      return row === null
        ? this.i18n.t('game.zesde-kaart.tooLow.you', { card })
        : this.i18n.t('game.zesde-kaart.confirmRow', {
            row: row + 1,
            points: sumPoints(state.rows[row]),
          });
    }
    if (state.yourChoice !== null) {
      return this.i18n.t('game.zesde-kaart.youChose', { card: state.yourChoice });
    }
    const selected = this.selected();
    return selected === null
      ? this.i18n.t('game.zesde-kaart.choose', { round: state.round })
      : this.i18n.t('game.zesde-kaart.confirm', { card: selected });
  });

  /** De tekst op de grote knop zodra er iets gekozen is om te spelen. */
  protected readonly playable = computed(() => {
    const card = this.selected();
    const row = this.pickedRow();
    if (this.canChoose() && card !== null) {
      return this.i18n.t('game.zesde-kaart.play', { card });
    }
    return this.mustTakeRow() && row !== null
      ? this.i18n.t('game.zesde-kaart.takeRow', {
          row: row + 1,
          points: sumPoints(this.rows()[row]),
        })
      : '';
  });

  protected readonly endText = computed(() => {
    const end = this.state()?.end ?? '';
    return end === 'one-round'
      ? this.i18n.t('game.zesde-kaart.help.end.one')
      : end === 'three-rounds'
        ? this.i18n.t('game.zesde-kaart.help.end.three')
        : this.i18n.t('game.zesde-kaart.help.end.limit', { limit: end });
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
          this.rememberTable();
        } else if (this.feed.pending() > 0 && !this.shown()) {
          void this.playQueue();
        }
      });
    });
  }

  protected emptySlots(row: readonly number[]): number[] {
    return Array.from({ length: 5 - row.length }, (_, index) => index);
  }

  protected async chooseCard(card: number): Promise<void> {
    if (!this.canChoose()) {
      return;
    }
    if (this.selected() !== card) {
      this.selected.set(card);
      return;
    }
    await this.send(
      { type: 'choose', card },
      () => this.selected() === card && this.state()?.yourChoice === null,
    );
  }

  protected async chooseRow(row: number): Promise<void> {
    if (!this.mustTakeRow()) {
      return;
    }
    if (this.pickedRow() !== row) {
      this.pickedRow.set(row);
      return;
    }
    await this.send({ type: 'takeRow', row }, () => this.pickedRow() === row);
  }

  /** De grote knop: hetzelfde als een tweede tik op de gekozen kaart of rij. */
  protected playSelected(): void {
    const card = this.selected();
    const row = this.pickedRow();
    if (this.canChoose() && card !== null) {
      void this.chooseCard(card);
    } else if (row !== null) {
      void this.chooseRow(row);
    }
  }

  protected cost(row: readonly number[]): number {
    return sumPoints(row);
  }

  protected cardLabel(card: number): string {
    return this.i18n.t('game.zesde-kaart.card', { card, points: pointsOf(card) });
  }

  protected rowLabel(row: number): string {
    const cards = this.rows()[row];
    return this.i18n.t('game.zesde-kaart.row', {
      row: row + 1,
      cards: cards.join(', '),
      points: sumPoints(cards),
    });
  }

  protected nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  /** Stuurt een zet. Mislukt hij, dan staat de keuze er nog en gaat de focus daarnaar terug. */
  private async send(move: unknown, failed: () => boolean): Promise<void> {
    const button = document.activeElement as HTMLElement | null;
    this.flights()?.remember();
    await this.submit()(move);
    this.focusAfterRender(() => (failed() ? button : this.board()?.nativeElement));
  }

  private focusAfterRender(target: () => HTMLElement | null | undefined): void {
    afterNextRender(() => target()?.focus({ preventScroll: true }), { injector: this.injector });
  }

  private async playQueue(): Promise<void> {
    const state = this.state();
    if (!state) {
      return;
    }
    this.playback?.set(true);
    // De punten van voor deze gebeurtenissen: die van nu, min wat er nog afgespeeld wordt.
    const points = new Map(state.players.map((player) => [player.seat, player.points]));
    for (const event of this.feed.queue()) {
      if (event.type === 'placed') {
        const { seat, points: taken } = event as PlacedEvent;
        points.set(seat, (points.get(seat) ?? 0) - taken);
      }
    }
    this.shown.set({ rows: this.lastRows, cards: this.lastCards, placed: this.lastPlaced, points });

    // Een voor een: zo loopt het log niet voor. Wat er intussen binnenkomt, sluit achteraan.
    for (let event = this.feed.take(); event; event = this.feed.take()) {
      await this.playEvent(event, this.feed.pending() === 0);
      if (this.destroyed) {
        return;
      }
    }
    this.current.set(null);
    this.changedRow.set(null);
    this.shown.set(null);
    this.detail.set('');
    this.rememberTable();
    this.playback?.set(false);
  }

  // Wat er op tafel ligt. De view loopt voor op het afspelen, dus dat begint vanaf dit beeld.
  private lastRows: readonly (readonly number[])[] = [];
  private lastCards: readonly PlayedCard[] = [];
  private lastPlaced = 0;

  private rememberTable(): void {
    this.lastRows = this.state()?.rows ?? [];
    this.lastCards = this.state()?.queue ?? [];
    this.lastPlaced = 0;
  }

  /** Hoeveel kaarten iedereen nu nog heeft: de view telt al mee wat nog afgespeeld wordt. */
  private readonly cardsLeft = computed(() => {
    const queue = this.feed.queue();
    const end = queue.findIndex((event) => event.type === 'roundEnded');
    const tricks = (end < 0 ? queue : queue.slice(0, end)).filter(
      (event) => event.type === 'revealed',
    ).length;
    return tricks + (end < 0 && !this.summary() ? (this.state()?.hand.length ?? 0) : 0);
  });

  private cardsText(cards: readonly PlayedCard[]): string {
    return cards.map(({ seat, card }) => `${this.nameOf(seat)}: ${card}`).join(', ');
  }

  /** De melding bij een gebeurtenis, ook voor het log. */
  private textOf(event: GameEvent): string {
    switch (event.type) {
      case 'revealed':
        return `${this.i18n.t('game.zesde-kaart.allChosen')} ${this.cardsText((event as RevealedEvent).cards)}`;
      case 'placed': {
        const { seat, card, row, points } = event as PlacedEvent;
        const params = { name: this.nameOf(seat), card, row: row + 1, points };
        if (points === 0) {
          return this.i18n.t('game.zesde-kaart.placed', params);
        }
        return seat === this.mySeatNo()
          ? this.i18n.t('game.zesde-kaart.took.you', params)
          : this.i18n.t('game.zesde-kaart.took.other', params);
      }
      case 'roundEnded':
        return `${this.i18n.t('game.zesde-kaart.roundDone', { round: event['round'] as number })}: ${(
          event['scores'] as readonly RoundScore[]
        )
          .map((score) => `${this.nameOf(score.seat)} ${score.total}`)
          .join(', ')}`;
      default:
        return '';
    }
  }

  private async playEvent(event: GameEvent, isLast: boolean): Promise<void> {
    this.current.set(null);
    this.changedRow.set(null);
    switch (event.type) {
      case 'revealed': {
        const { cards } = event as RevealedEvent;
        this.announcement.set(this.i18n.t('game.zesde-kaart.allChosen'));
        this.detail.set(this.cardsText(cards));
        this.fx.play('card');
        const flew = this.flights()?.ready() === true && (await this.flyRevealed(cards));
        this.show({ cards, placed: 0 });
        await sleep(flew ? REVEAL_MS / 2 : REVEAL_MS);
        break;
      }
      case 'placed': {
        const placed = event as PlacedEvent;
        const points = new Map(this.shown()?.points);
        points.set(placed.seat, placed.total);
        if (placed.points > 0) {
          this.detail.set('');
          this.announcement.set(this.textOf(event));
          this.fx.play('boom');
          this.takenRow.set(placed.row);
          this.moment.set({
            tone: 'bad',
            title: `+${placed.points}`,
            sub: this.textOf(event),
            seat: placed.seat,
          });
        }
        const flew = this.flights()?.ready() === true && (await this.flyPlaced(placed));
        this.show({ rows: placed.rows, placed: this.lastPlaced + 1, points });
        this.takenRow.set(null);
        this.current.set(placed.card);
        if (placed.points === 0) {
          this.fx.play('place');
        }
        this.changedRow.set(placed.row);
        const pause =
          placed.points > 0 ? TAKE_MS : this.lastCards.length > 5 ? PLACE_FAST_MS : PLACE_MS;
        await sleep(flew ? pause / 3 : pause);
        this.moment.set(null);
        break;
      }
      case 'roundEnded':
        await this.showRound(event, !isLast);
        break;
      case 'dealt':
        this.show({ rows: event['rows'] as Shown['rows'], cards: [], placed: 0 });
        break;
    }
  }

  /** Alle gekozen kaarten vliegen uit de handen naar de tafel. */
  private async flyRevealed(cards: readonly PlayedCard[]): Promise<boolean> {
    const flights = this.flights();
    if (!flights?.ready()) {
      return false;
    }
    const from = cards.map(({ seat, card }) =>
      seat === this.mySeatNo() ? flights.own(card) : this.seatBox(seat),
    );
    this.arriving.set(new Set(cards.map(({ card }) => card)));
    this.show({ cards, placed: 0 });
    await flights.rendered();
    const flew = await flights.fly(
      cards.map(({ card }, index) => ({
        card,
        from: from[index],
        to: flights.box(`revealed-${card}`),
      })),
      { duration: 600, stagger: 60 },
    );
    this.arriving.set(new Set());
    return flew;
  }

  /** Een kaart schuift naar zijn rij. Wie een rij pakt, krijgt die kaarten eerst een voor een. */
  private async flyPlaced({ seat, card, row, rows, points }: PlacedEvent): Promise<boolean> {
    const flights = this.flights();
    if (!flights?.ready()) {
      return false;
    }
    const from = flights.box(`revealed-${card}`);
    if (points > 0) {
      await sleep(ALARM_MS);
      const taken = this.shown()?.rows[row] ?? [];
      const to = this.seatBox(seat);
      const list = taken.map((old) => ({ card: old, from: flights.box(`slot-${old}`), to }));
      this.show({ rows: (this.shown()?.rows ?? []).map((old, i) => (i === row ? [] : old)) });
      await flights.fly(list, SWEEP);
    }
    this.arriving.set(new Set([card]));
    this.show({ rows });
    await flights.rendered();
    const flew = await flights.fly([{ card, from, to: flights.box(`slot-${card}`) }], {
      duration: SLIDE_MS,
    });
    this.arriving.set(new Set());
    return flew;
  }

  /** Het gezicht van een speler: daar komen zijn kaarten vandaan en daar gaan ze heen. */
  private seatBox(seat: number): Box | null {
    return this.flights()?.box(`seat-${seat}`) ?? null;
  }

  /** Toont de tussenstand tot de speler verder gaat. */
  private async showRound(event: GameEvent, next: boolean): Promise<void> {
    const round = event['round'] as number;
    this.announcement.set(this.i18n.t('game.zesde-kaart.roundDone', { round }));
    this.detail.set('');
    // Nu wacht het spel op de speler, niet op het afspelen.
    this.playback?.set(!next);
    await this.end.show({ round, scores: event['scores'] as readonly RoundScore[] }, next);
    this.playback?.set(true);
    this.focusAfterRender(() => this.board()?.nativeElement);
  }

  private show(change: Partial<Shown>): void {
    const shown = this.shown();
    if (!shown) {
      return;
    }
    const next = { ...shown, ...change };
    this.lastRows = next.rows;
    this.lastCards = next.cards;
    this.lastPlaced = next.placed;
    this.shown.set(next);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
