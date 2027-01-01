import { NgTemplateOutlet } from '@angular/common';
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
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';
import { Die } from '../shared/die';
import { TablePlayback } from '../shared/table-playback';

interface PlayerView {
  readonly seat: number;
  readonly points: number;
  readonly out: boolean;
}

interface DieView {
  /** Null als jij deze steen niet mag zien. */
  readonly value: number | null;
  readonly open: boolean;
}

/** De kijk op het spel, zoals `BluffPoker::view()` op de server hem geeft. */
export interface BlufpokerView {
  readonly round: number;
  readonly phase: 'open' | 'respond' | 'turn' | 'poker' | 'over';
  readonly settings: { readonly points: string; readonly end: string; readonly rethrow: string };
  readonly turnSeat: number | null;
  readonly nextSeat: number | null;
  readonly direction: 1 | -1;
  readonly chooseDirection: boolean;
  readonly players: readonly PlayerView[];
  readonly value: number | null;
  readonly announcerSeat: number | null;
  readonly dice: readonly DieView[];
  readonly throws: number;
  readonly throwable: readonly number[];
  readonly canLook: boolean;
  readonly announcements: readonly number[];
}

interface Table {
  readonly round: number;
  readonly players: readonly PlayerView[];
  readonly value: number | null;
  readonly announcerSeat: number | null;
  readonly dice: readonly DieView[];
  /** De beker is net opgetild. */
  readonly lifted: boolean;
}

const HIDDEN: readonly DieView[] = [0, 1, 2].map(() => ({ value: null, open: false }));

/** De tafel van Blufpoker: spelers, de beker met stenen en de keuzes in je beurt. */
@Component({
  selector: 'dg-blufpoker',
  imports: [Avatar, Die, NgTemplateOutlet],
  styleUrl: './blufpoker.scss',
  template: `
    @if (state(); as state) {
      <div
        class="table"
        [class.table--done]="done()"
        [class.table--many]="players().length > 5"
        [style.--cols]="columns()"
      >
        <ul class="players" [attr.aria-label]="i18n.t('game.blufpoker.players')">
          @for (player of players(); track player.seat) {
            <li
              class="player"
              [class.player--turn]="player.turn"
              [class.player--out]="player.out"
              [class.player--me]="player.me"
              [class.player--hit]="hit()?.seat === player.seat"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <span class="player__face" [style.--full]="player.full">
                <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                <span class="player__points" aria-hidden="true">{{ player.points }}</span>
              </span>
              <span class="player__name">{{ player.name }}</span>
              <span class="sr-only">{{ player.spoken }}</span>
            </li>
          }
        </ul>

        <div
          #board
          class="board bluf__board"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.blufpoker.table')"
        >
          <div class="felt" [class.felt--shake]="verdict() === 'call'">
            <p class="meta bluf__meta">
              {{
                i18n.t('game.blufpoker.meta', {
                  round: table().round,
                  points: state.settings.points,
                })
              }}
            </p>

            <div class="middle">
              <p class="bluf__value">
                @for (call of calls(); track call.value) {
                  <span class="call" [class.call--poker]="call.value % 111 === 0">
                    <dg-avatar [name]="call.name" [bot]="call.bot" [seat]="call.seat" />
                    <span class="call__bubble">
                      <span class="call__name">{{ call.name }}</span>
                      <strong>{{ call.value }}</strong>
                    </span>
                  </span>
                }
              </p>

              @if (hit(); as hit) {
                <div class="hit" aria-hidden="true" [class.hit--out]="hit.out">
                  <dg-avatar [name]="nameOf(hit.seat)" [bot]="isBot(hit.seat)" [seat]="hit.seat" />
                  @if (hit.out) {
                    <svg class="hit__cross" viewBox="0 0 100 100" focusable="false">
                      <path d="M14 14L86 86M86 14L14 86" />
                    </svg>
                  } @else {
                    <span class="hit__mark chip">+1</span>
                  }
                </div>
              } @else {
                <div class="tray" [class.tray--lifted]="table().lifted">
                  @if (cup(); as cup) {
                    <span
                      class="cup cup--{{ cup }}"
                      aria-hidden="true"
                      [class.cup--shake]="shaking()"
                    >
                      <ng-container [ngTemplateOutlet]="leather" />
                    </span>
                  } @else if (table().lifted) {
                    <span class="cup-off" aria-hidden="true">
                      <ng-container [ngTemplateOutlet]="leather" />
                    </span>
                  }
                  @for (die of dice(); track $index) {
                    <button
                      type="button"
                      class="die"
                      [class.die--pickable]="pickable().includes($index)"
                      [class.die--picked]="picked().includes($index)"
                      [class.die--open]="die.open"
                      [class.die--covered]="covered() && !die.open"
                      [disabled]="!pickable().includes($index)"
                      [attr.aria-pressed]="
                        pickable().includes($index) ? picked().includes($index) : null
                      "
                      [attr.aria-label]="die.label"
                      (click)="toggle($index)"
                    >
                      <dg-die [value]="die.value" [roll]="rolls()" />
                      @if (die.open && !table().lifted) {
                        <span class="die__tag" aria-hidden="true">{{
                          i18n.t('game.blufpoker.open')
                        }}</span>
                      }
                    </button>
                  }
                </div>
              }

              @switch (verdict()) {
                @case ('call') {
                  <strong class="stamp stamp--call" aria-hidden="true">{{
                    i18n.t('game.blufpoker.bluff')
                  }}</strong>
                }
                @case ('lie') {
                  <strong class="stamp stamp--lie" aria-hidden="true">{{
                    i18n.t('game.blufpoker.stamp.lie')
                  }}</strong>
                }
                @case ('honest') {
                  <strong class="stamp stamp--honest" aria-hidden="true">{{
                    i18n.t('game.blufpoker.stamp.honest')
                  }}</strong>
                }
              }
            </div>

            <p
              class="message bluf__message"
              [class.message--empty]="!message()"
              aria-live="polite"
              [class.message--late]="verdict() !== null"
            >
              {{ message() }}
            </p>
          </div>

          @if (!done()) {
            <div class="actions" [class.actions--announce]="myTurn() && stage() === 'announce'">
              @if (myTurn()) {
                @switch (stage()) {
                  @case ('respond') {
                    <button
                      type="button"
                      class="button actions__believe"
                      (click)="send({ type: 'believe' })"
                    >
                      {{ i18n.t('game.blufpoker.believe') }}
                    </button>
                    <button
                      type="button"
                      class="button actions__bluff"
                      (click)="send({ type: 'bluff' })"
                    >
                      {{ i18n.t('game.blufpoker.bluff') }}
                    </button>
                  }
                  @case ('cup') {
                    <button type="button" class="button" (click)="send({ type: 'look' })">
                      {{ i18n.t('game.blufpoker.look') }}
                    </button>
                    <button type="button" class="button button--secondary" (click)="announce(true)">
                      {{ i18n.t('game.blufpoker.passBlind') }}
                    </button>
                  }
                  @case ('throw') {
                    @if (state.chooseDirection) {
                      <button
                        type="button"
                        class="button button--secondary"
                        (click)="flipped.set(!flipped())"
                      >
                        {{ i18n.t('game.blufpoker.next', { name: nextName() }) }}
                      </button>
                    }
                    <button
                      type="button"
                      class="button"
                      [class.actions__main]="mustThrowAll() && state.throws === 0"
                      [disabled]="throwDice().length === 0"
                      (click)="throw()"
                    >
                      {{ throwText() }}
                    </button>
                    @if (state.announcements.length > 0) {
                      <button
                        type="button"
                        class="button"
                        [class.button--secondary]="throwDice().length > 0"
                        (click)="announce(true)"
                      >
                        {{ i18n.t('game.blufpoker.toAnnounce') }}
                      </button>
                    }
                  }
                  @case ('announce') {
                    <div class="picker">
                      <button
                        type="button"
                        class="icon-button step"
                        [disabled]="options().indexOf(value()!) <= 0"
                        [attr.aria-label]="i18n.t('game.blufpoker.lower')"
                        (click)="step(-1)"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                          <path d="M5 12h14" />
                        </svg>
                      </button>
                      <span class="picker__value">
                        <label class="actions__label" for="bluf-value">
                          {{ i18n.t('game.blufpoker.yourValue') }}
                          @if (truth(); as truth) {
                            <span>({{ i18n.t(truth) }})</span>
                          }
                        </label>
                        <select id="bluf-value" (change)="chosen.set(+$any($event.target).value)">
                          @for (option of options(); track option) {
                            <option [value]="option" [selected]="option === value()">
                              {{ option }}{{ option % 111 === 0 ? ' (poker)' : '' }}
                            </option>
                          }
                        </select>
                      </span>
                      <button
                        type="button"
                        class="icon-button step"
                        [disabled]="options().indexOf(value()!) >= options().length - 1"
                        [attr.aria-label]="i18n.t('game.blufpoker.higher')"
                        (click)="step(1)"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                          <path d="M5 12h14M12 5v14" />
                        </svg>
                      </button>
                    </div>
                    <button type="button" class="button actions__main" (click)="sendValue()">
                      {{ i18n.t('game.blufpoker.announce', { value: value() ?? '' }) }}
                    </button>
                    @if (canGoBack()) {
                      <button
                        type="button"
                        class="button button--secondary"
                        (click)="announce(false)"
                      >
                        {{ i18n.t('game.blufpoker.back') }}
                      </button>
                    }
                  }
                }
              }
            </div>
          }
        </div>

        <details class="help bluf__help">
          <summary>{{ i18n.t('game.blufpoker.help') }}</summary>
          <p>{{ i18n.t('game.blufpoker.help.values') }}</p>
          <p>{{ i18n.t('game.blufpoker.help.turn') }}</p>
          <p>{{ i18n.t('game.blufpoker.help.poker') }}</p>
          <p>
            {{
              i18n.text(
                state.settings.end === 'one-loser'
                  ? 'game.blufpoker.help.loser'
                  : 'game.blufpoker.help.last'
              )
            }}
          </p>
        </details>
      </div>

      <!-- De leren beker, met de opening naar beneden. -->
      <ng-template #leather>
        <svg viewBox="0 0 200 190" focusable="false">
          <defs>
            <linearGradient id="bluf-leather" x1="0" x2="1">
              <stop offset="0" stop-color="#3d1a09" />
              <stop offset="0.22" stop-color="#a85a2a" />
              <stop offset="0.38" stop-color="#d98a4c" />
              <stop offset="0.6" stop-color="#8d451c" />
              <stop offset="1" stop-color="#351506" />
            </linearGradient>
            <linearGradient id="bluf-band" x1="0" x2="1">
              <stop offset="0" stop-color="#2a1005" />
              <stop offset="0.36" stop-color="#8b4a22" />
              <stop offset="1" stop-color="#220c03" />
            </linearGradient>
          </defs>
          <path
            d="M42 16Q100 -4 158 16L186 166Q100 200 14 166Z"
            fill="url(#bluf-leather)"
            stroke="#260e03"
            stroke-width="4"
            stroke-linejoin="round"
          />
          <path d="M42 16Q100 -4 158 16Q100 36 42 16Z" fill="#c67a40" opacity="0.75" />
          <path
            d="M17 148Q100 182 183 148L186 166Q100 200 14 166Z"
            fill="url(#bluf-band)"
            stroke="#260e03"
            stroke-width="3"
          />
          <path d="M39 34Q100 54 161 34L163 46Q100 66 37 46Z" fill="url(#bluf-band)" />
          <g fill="none" stroke="#f3cf97" stroke-width="2.5" stroke-dasharray="7 6">
            <path d="M20 142Q100 176 180 142" />
            <path d="M36 54Q100 74 164 54" />
          </g>
          <!-- Brandmerk: een steen. -->
          <g transform="rotate(-8 100 105)" opacity="0.7">
            <rect
              x="80"
              y="84"
              width="40"
              height="40"
              rx="9"
              fill="none"
              stroke="#3a1807"
              stroke-width="5"
            />
            <g fill="#3a1807">
              <circle cx="91" cy="95" r="4" />
              <circle cx="100" cy="104" r="4" />
              <circle cx="109" cy="113" r="4" />
            </g>
          </g>
          <path
            d="M62 62Q56 100 50 136"
            fill="none"
            stroke="#fff"
            stroke-width="7"
            stroke-linecap="round"
            opacity="0.22"
          />
        </svg>
      </ng-template>
    }
  `,
})
export class Blufpoker {
  protected readonly i18n = inject(I18n);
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
  private readonly injector = inject(Injector);

  protected readonly state = computed(() => this.view() as BlufpokerView | undefined);
  private readonly announcement = signal('');
  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      round: state?.round ?? 0,
      players: state?.players ?? [],
      value: state?.value ?? null,
      announcerSeat: state?.announcerSeat ?? null,
      dice: state?.dice ?? HIDDEN,
      lifted: state?.phase === 'over',
    };
  });
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    () => {
      this.announcement.set('');
      this.clearMoment();
    },
  );
  protected readonly table = this.playback.table;
  /** Afgelopen, en alle zetten zijn getoond. */
  protected readonly done = computed(() => !!this.result() && !this.playback.playing());

  /** De beker wordt nu geschud. */
  protected readonly shaking = signal(false);
  /** Telt de open worpen: bij elke nieuwe rollen de stenen. */
  protected readonly rolls = signal(0);
  /** Iemand riep bluf: eerst die roep, dan wat de beker laat zien. */
  protected readonly verdict = signal<'call' | 'lie' | 'honest' | null>(null);
  /** Wie net een strafpunt krijgt; staat groot op tafel. */
  protected readonly hit = signal<{ seat: number; out: boolean } | null>(null);

  /** Tot vijf spelers op een rij, daarboven twee rijen. */
  protected readonly columns = computed(() => {
    const count = this.table().players.length;
    return count > 5 ? Math.ceil(count / 2) : count;
  });
  /** De melding op tafel; een lijst van hooguit een, zodat elke nieuwe melding binnenploft. */
  protected readonly calls = computed(() => {
    const { value, announcerSeat } = this.table();
    return value === null || this.hit() || this.done()
      ? []
      : [
          {
            value,
            seat: announcerSeat,
            name: this.nameOf(announcerSeat),
            bot: this.isBot(announcerSeat),
          },
        ];
  });

  protected readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([
      state?.round,
      state?.phase,
      state?.turnSeat,
      state?.throws,
      state?.value,
      state?.canLook,
      state?.dice,
    ]);
  });
  protected readonly picked = linkedSignal<string, readonly number[]>({
    source: this.position,
    computation: () => [],
  });
  protected readonly flipped = linkedSignal({ source: this.position, computation: () => false });
  /** Kiest de speler nu een melding, terwijl gooien of kijken ook nog kan? */
  private readonly announcing = linkedSignal({ source: this.position, computation: () => false });

  protected readonly canGoBack = computed(() => {
    const state = this.state();
    return !!state && (state.canLook || state.throwable.length > 0);
  });
  protected readonly stage = computed(() => {
    const state = this.state();
    if (state?.phase === 'respond') {
      return 'respond';
    }
    if (this.announcing() || !this.canGoBack()) {
      return 'announce';
    }
    return state?.canLook ? 'cup' : 'throw';
  });

  /** De stenen die je nu kunt aantikken: om te gooien, of om open te leggen bij je melding. */
  protected readonly pickable = computed<readonly number[]>(() => {
    const state = this.state();
    if (!state || !this.myTurn()) {
      return [];
    }
    if (this.stage() === 'throw') {
      return this.mustThrowAll() ? [] : state.throwable;
    }
    return this.stage() === 'announce'
      ? [0, 1, 2].filter((i) => !state.dice[i].open && state.dice[i].value !== null)
      : [];
  });
  protected readonly mustThrowAll = computed(() => {
    const state = this.state();
    return state?.phase === 'open' || (state?.phase === 'poker' && state.throws === 0);
  });
  protected readonly throwDice = computed(() =>
    this.mustThrowAll() ? [0, 1, 2] : [...this.picked()].sort((a, b) => a - b),
  );

  /** De meldingen die passen bij de stenen die open liggen of komen te liggen. */
  protected readonly options = computed(() => {
    const state = this.state();
    if (!state) {
      return [];
    }
    const open = state.dice.filter((die, i) => die.open || this.picked().includes(i));
    const fitting = state.announcements.filter((value) =>
      contains(
        value,
        open.map((die) => die.value),
      ),
    );
    return fitting.length > 0 ? fitting : state.announcements;
  });
  /** De melding die de speler zelf koos in de lijst. */
  protected readonly chosen = linkedSignal<string, number | null>({
    source: this.position,
    computation: () => null,
  });
  /** Zonder eigen keuze: de echte waarde als je die kent en mag melden, anders de laagste melding. */
  protected readonly value = computed(() => {
    const options = this.options();
    return (
      [this.chosen(), this.realValue()].find(
        (value) => value !== null && options.includes(value),
      ) ??
      options[0] ??
      null
    );
  });
  private readonly realValue = computed(() => {
    const values = (this.state()?.dice ?? []).map((die) => die.value);
    return values.includes(null)
      ? null
      : Number([...values].sort((a, b) => (b ?? 0) - (a ?? 0)).join(''));
  });

  protected readonly covered = computed(() => {
    const table = this.table();
    return !table.lifted && table.dice.some((die) => !die.open && die.value === null);
  });

  /** Hoe de beker staat: over de stenen, of gekanteld zodat alleen jij eronder kijkt. */
  protected readonly cup = computed(() => {
    const table = this.table();
    if (this.covered()) {
      return 'down';
    }
    return !table.lifted && table.dice.some((die) => !die.open) ? 'peek' : null;
  });

  /** Klopt de gekozen melding met wat er ligt? Onbekend als je niet gekeken hebt. */
  protected readonly truth = computed<TranslationKey | null>(() =>
    this.realValue() === null
      ? null
      : this.realValue() === this.value()
        ? 'game.blufpoker.isTrue'
        : 'game.blufpoker.isBluff',
  );

  protected readonly dice = computed(() =>
    this.table().dice.map((die, index) => ({
      ...die,
      label:
        die.value === null
          ? this.i18n.t('game.blufpoker.die.hidden', { number: index + 1 })
          : this.i18n.t(die.open ? 'game.blufpoker.die.open' : 'game.blufpoker.die.yours', {
              number: index + 1,
              value: die.value,
            }),
    })),
  );

  protected readonly players = computed(() =>
    this.table().players.map((player) => ({
      ...player,
      name: this.nameOf(player.seat),
      bot: this.isBot(player.seat),
      full: player.points / Number(this.state()?.settings.points ?? 1),
      me: player.seat === this.mySeatNo(),
      turn: !this.playback.playing() && this.state()?.turnSeat === player.seat,
      spoken: this.i18n.t(player.out ? 'game.blufpoker.spokenOut' : 'game.blufpoker.spoken', {
        points: player.points,
      }),
    })),
  );

  protected readonly nextName = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    const left = state.players.filter((player) => !player.out).map((player) => player.seat);
    const direction = this.flipped() ? -state.direction : state.direction;
    const index = left.indexOf(this.mySeatNo()) + direction + left.length;
    return this.nameOf(left[index % left.length]);
  });

  protected readonly throwText = computed(() => {
    const state = this.state();
    if (state?.phase === 'open') {
      return this.i18n.t(THROWS[state.throws] ?? THROWS[0]);
    }
    return this.mustThrowAll()
      ? this.i18n.t('game.blufpoker.throw')
      : this.i18n.t('game.blufpoker.throwPicked', { count: this.throwDice().length });
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.playback.playing()) {
      return this.announcement();
    }
    if (!state || state.turnSeat !== this.mySeatNo()) {
      return '';
    }
    const value = state.value ?? '';
    if (state.phase === 'poker') {
      return this.i18n.t('game.blufpoker.pokerTurn', { value, left: 3 - state.throws });
    }
    switch (this.stage()) {
      case 'respond':
        return this.i18n.t('game.blufpoker.respond', {
          name: this.nameOf(state.announcerSeat),
          value,
        });
      case 'cup':
        return this.i18n.t('game.blufpoker.cup', { value });
      case 'throw':
        if (state.phase === 'open') {
          return this.i18n.t(
            state.throws === 0 ? 'game.blufpoker.start' : 'game.blufpoker.startAgain',
          );
        }
        return this.i18n.t('game.blufpoker.rethrow', { value });
      default:
        return this.i18n.t(
          this.pickable().length > 0 ? 'game.blufpoker.chooseOpen' : 'game.blufpoker.choose',
        );
    }
  });

  protected nameOf(seatNo: number | null): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  protected isBot(seatNo: number | null): boolean {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.kind === 'bot';
  }

  /** Een melding hoger of lager. */
  protected step(by: 1 | -1): void {
    const options = this.options();
    const next = options[options.indexOf(this.value() ?? 0) + by];
    if (next !== undefined) {
      this.chosen.set(next);
    }
  }

  protected toggle(index: number): void {
    if (!this.pickable().includes(index)) {
      return;
    }
    // Een voor een gooien: dan is er steeds maar een steen gekozen.
    const single =
      this.stage() === 'throw' &&
      this.state()?.phase === 'turn' &&
      this.state()?.settings.rethrow === 'one-by-one';
    this.picked.update((picked) =>
      picked.includes(index)
        ? picked.filter((other) => other !== index)
        : single
          ? [index]
          : [...picked, index],
    );
  }

  protected announce(on: boolean): void {
    this.picked.set([]);
    this.announcing.set(on);
    this.focusBoard();
  }

  protected throw(): Promise<void> {
    const direction = this.state()?.direction ?? 1;
    return this.send({
      type: 'throw',
      dice: this.throwDice(),
      ...(this.flipped() ? { direction: -direction } : {}),
    });
  }

  protected sendValue(): Promise<void> {
    return this.send({
      type: 'announce',
      value: this.value(),
      open: [...this.picked()].sort((a, b) => a - b),
    });
  }

  protected async send(move: unknown): Promise<void> {
    if (!this.myTurn()) {
      return;
    }
    await this.submit()(move);
    this.focusBoard();
  }

  /** De knoppen wisselen per stap; zo raakt de focus niet kwijt. */
  private focusBoard(): void {
    afterNextRender(
      () => {
        if (!document.activeElement || document.activeElement === document.body) {
          this.board()?.nativeElement.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private clearMoment(): void {
    this.shaking.set(false);
    this.verdict.set(null);
    this.hit.set(null);
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const seat = event['seat'] as number;
    const you = seat === this.mySeatNo();
    const name = this.nameOf(seat);
    const say = (key: string, params: Record<string, string | number> = {}): void =>
      this.announcement.set(
        this.i18n.t(`game.blufpoker.event.${key}${you ? '.you' : ''}` as TranslationKey, {
          name,
          ...params,
        }),
      );

    this.clearMoment();
    switch (event.type) {
      case 'roundStarted': {
        const starter = event['starter'] as number;
        this.playback.update((table) => ({
          ...table,
          round: event['round'] as number,
          value: null,
          announcerSeat: null,
          dice: HIDDEN,
          lifted: false,
        }));
        this.announcement.set(
          starter === this.mySeatNo()
            ? this.i18n.t('game.blufpoker.event.starts.you')
            : this.i18n.t('game.blufpoker.event.starts', { name: this.nameOf(starter) }),
        );
        return this.playback.pause(900);
      }
      case 'thrown': {
        const open = event['open'] as readonly number[];
        this.playback.update((table) => ({
          ...table,
          dice: table.dice.map((die, i) =>
            open.includes(i) || !die.open ? { value: null, open: false } : die,
          ),
        }));
        this.shaking.set(true);
        this.fx.play('dice');
        say(event['blind'] ? 'thrownBlind' : 'thrown', { count: event['count'] as number });
        return this.playback.pause(you ? 350 : 1000);
      }
      case 'looked':
        this.fx.play('card');
        say('looked');
        return this.playback.pause(you ? 200 : 800);
      case 'announced': {
        const dice = event['dice'] as readonly (number | null)[];
        this.playback.update((table) => ({
          ...table,
          value: event['value'] as number,
          announcerSeat: seat,
          dice: dice.map((value, i) => ({
            // Wat je al gezien had, blijft liggen.
            value: value ?? table.dice[i].value,
            open: value !== null,
          })),
        }));
        this.fx.play('place');
        say(event['blind'] ? 'announcedBlind' : 'announced', { value: event['value'] as number });
        return this.playback.pause(you ? 700 : 1500);
      }
      case 'believed':
        this.fx.play('pop');
        say('believed');
        return this.playback.pause(you ? 300 : 900);
      case 'revealed': {
        this.showDice(event);
        const announcer = event['announcer'] as number;
        this.verdict.set('call');
        this.fx.play('boom');
        say('bluff');
        this.announcement.update(
          (text) =>
            `${text} ${this.i18n.t(
              event['honest']
                ? 'game.blufpoker.event.honest'
                : announcer === this.mySeatNo()
                  ? 'game.blufpoker.event.lie.you'
                  : 'game.blufpoker.event.lie',
              { real: event['real'] as number, name: this.nameOf(announcer) },
            )}`,
        );
        // Eerst de roep en de beker die omhoog gaat, dan pas het oordeel.
        await this.playback.pause(1000);
        this.verdict.set(event['honest'] ? 'honest' : 'lie');
        this.fx.play(event['honest'] ? 'coin' : 'bad');
        return this.playback.pause(1800);
      }
      case 'pokerThrown':
        this.showDice(event);
        this.rolls.update((rolls) => rolls + 1);
        this.fx.play('dice');
        say('pokerThrown', { left: event['left'] as number });
        return this.playback.pause(you ? 700 : 1500);
      case 'tied':
        this.announcement.set(this.i18n.t('game.blufpoker.event.tied'));
        return this.playback.pause(1800);
      case 'penalty':
        this.playback.update((table) => ({
          ...table,
          players: table.players.map((player) =>
            player.seat === seat
              ? { ...player, points: event['points'] as number, out: event['out'] as boolean }
              : player,
          ),
        }));
        this.hit.set({ seat, out: event['out'] as boolean });
        this.fx.play(event['out'] ? 'boom' : 'bad');
        say(event['out'] ? 'out' : 'penalty');
        return this.playback.pause(1600);
    }
  }

  private showDice(event: GameEvent): void {
    const dice = event['dice'] as readonly number[];
    this.playback.update((table) => ({
      ...table,
      dice: dice.map((value) => ({ value, open: true })),
      lifted: true,
    }));
  }
}

const THROWS = [
  'game.blufpoker.throw',
  'game.blufpoker.throwAgain',
  'game.blufpoker.throwBlind',
] as const;

/** Zitten alle open stenen in deze waarde? */
function contains(value: number, open: readonly (number | null)[]): boolean {
  const digits = [...String(value)].map(Number);
  return open.every((die) => {
    const index = digits.indexOf(die ?? 0);
    if (index >= 0) {
      digits.splice(index, 1);
    }
    return index >= 0;
  });
}
