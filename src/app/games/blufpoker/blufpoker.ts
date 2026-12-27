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
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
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
  imports: [Die],
  styleUrl: './blufpoker.scss',
  template: `
    @if (state(); as state) {
      <div class="bluf">
        <ul class="players" [attr.aria-label]="i18n.t('game.blufpoker.players')">
          @for (player of players(); track player.seat) {
            <li
              class="player"
              [class.player--turn]="player.turn"
              [class.player--out]="player.out"
              [class.player--me]="player.me"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <span class="player__name">{{ player.name }}</span>
              <span class="player__points" aria-hidden="true">{{ player.points }}</span>
              <span class="sr-only">{{ player.spoken }}</span>
            </li>
          }
        </ul>
        <p class="bluf__meta">
          {{
            i18n.t('game.blufpoker.meta', { round: table().round, points: state.settings.points })
          }}
        </p>

        <div
          #board
          class="bluf__board"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.blufpoker.table')"
        >
          <p class="bluf__value">
            @if (table().value !== null) {
              <span>{{ nameOf(table().announcerSeat) }}</span>
              <strong>{{ table().value }}</strong>
            }
          </p>
          <div class="tray" [class.tray--lifted]="table().lifted">
            @if (covered()) {
              <svg class="cup" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
                <path d="M24 8H96L110 88H10Z" fill="#8a4b22" stroke="#4d2710" stroke-width="4" />
                <path d="M18 74L102 74" stroke="#c98a55" stroke-width="5" />
                <ellipse cx="60" cy="9" rx="36" ry="6" fill="#a9622f" />
              </svg>
            }
            @for (die of dice(); track $index) {
              <button
                type="button"
                class="die"
                [class.die--picked]="picked().includes($index)"
                [class.die--open]="die.open"
                [class.die--covered]="covered() && !die.open"
                [disabled]="!pickable().includes($index)"
                [attr.aria-pressed]="pickable().includes($index) ? picked().includes($index) : null"
                [attr.aria-label]="die.label"
                (click)="toggle($index)"
              >
                <dg-die [value]="die.value" />
                @if (die.open && !table().lifted) {
                  <span class="die__tag" aria-hidden="true">{{
                    i18n.t('game.blufpoker.open')
                  }}</span>
                }
              </button>
            }
          </div>
          <p class="bluf__message" aria-live="polite">{{ message() }}</p>

          @if (myTurn()) {
            <div class="actions">
              @switch (stage()) {
                @case ('respond') {
                  <button type="button" class="button" (click)="send({ type: 'believe' })">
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
                    [disabled]="throwDice().length === 0"
                    (click)="throw()"
                  >
                    {{ throwText() }}
                  </button>
                  @if (state.announcements.length > 0) {
                    <button type="button" class="button button--secondary" (click)="announce(true)">
                      {{ i18n.t('game.blufpoker.toAnnounce') }}
                    </button>
                  }
                }
                @case ('announce') {
                  <label class="actions__label" for="bluf-value">
                    {{ i18n.t('game.blufpoker.yourValue') }}
                  </label>
                  <select
                    id="bluf-value"
                    class="select"
                    (change)="chosen.set(+$any($event.target).value)"
                  >
                    @for (option of options(); track option) {
                      <option [value]="option" [selected]="option === value()">
                        {{ option }}{{ option % 111 === 0 ? ' (poker)' : '' }}
                      </option>
                    }
                  </select>
                  <button type="button" class="button" (click)="sendValue()">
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
            </div>
          }
        </div>

        <details class="bluf__help">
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
    }
  `,
})
export class Blufpoker {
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
    () => this.announcement.set(''),
  );
  protected readonly table = this.playback.table;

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
  private readonly mustThrowAll = computed(() => {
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
        say(event['blind'] ? 'thrownBlind' : 'thrown', { count: event['count'] as number });
        return this.playback.pause(you ? 350 : 1000);
      }
      case 'looked':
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
        say(event['blind'] ? 'announcedBlind' : 'announced', { value: event['value'] as number });
        return this.playback.pause(you ? 700 : 1500);
      }
      case 'believed':
        say('believed');
        return this.playback.pause(you ? 300 : 900);
      case 'revealed': {
        this.showDice(event);
        const announcer = event['announcer'] as number;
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
        return this.playback.pause(2800);
      }
      case 'pokerThrown':
        this.showDice(event);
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
