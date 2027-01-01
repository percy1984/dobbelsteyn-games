import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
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
  readonly lives: number;
  readonly throws: number;
  readonly score: number | null;
  /** Gooit deze speler mee in deze ronde of beslissing? */
  readonly playing: boolean;
}

/** De kijk op het spel, zoals `Maxxen::view()` op de server hem geeft. */
export interface MaxxenView {
  readonly round: number;
  readonly phase: 'throw' | 'over';
  readonly settings: { readonly lives: string; readonly mex: 'double' | 'normal' };
  readonly turnSeat: number | null;
  readonly limit: number;
  readonly limitFixed: boolean;
  readonly tie: boolean;
  readonly mexes: number;
  readonly dice: readonly [number, number] | null;
  readonly canStop: boolean;
  readonly players: readonly PlayerView[];
}

interface Table {
  readonly round: number;
  readonly players: readonly PlayerView[];
  readonly dice: readonly number[] | null;
  /** De speler die net iets deed of aan de beurt is. */
  readonly seat: number | null;
}

const MEX = 1000;

/** De tafel van Maxxen: spelers met hun levenssteen en score, twee stenen en de knoppen. */
@Component({
  selector: 'dg-maxxen',
  imports: [Avatar, Die],
  styleUrl: './maxxen.scss',
  template: `
    @if (state(); as state) {
      <div
        class="table"
        [class.table--done]="done()"
        [class.table--many]="players().length > 5"
        [style.--cols]="columns()"
      >
        <ul class="players" [attr.aria-label]="i18n.t('game.maxxen.players')">
          @for (player of players(); track player.seat) {
            <li
              class="player"
              [class.player--turn]="player.turn"
              [class.player--out]="player.lives === 0"
              [class.player--me]="player.me"
              [class.player--lowest]="player.lowest"
              [class.player--hit]="hit()?.seat === player.seat"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <span class="player__face">
                <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
                @if (player.lives > 0) {
                  <dg-die class="player__lives" [value]="player.lives" [roll]="player.lives" />
                }
              </span>
              <span class="player__name">{{ player.name }}</span>
              <span class="sr-only">{{ player.spoken }}</span>
              <span class="player__score">{{ player.score }}</span>
              @if (player.lowest) {
                <span class="player__tag">{{ i18n.t('game.maxxen.lowest') }}</span>
              } @else if (player.deciding) {
                <span class="player__tag player__tag--tie">{{
                  i18n.t('game.maxxen.deciding')
                }}</span>
              }
            </li>
          }
        </ul>

        <div
          #board
          class="board mex__board"
          role="group"
          tabindex="-1"
          [attr.aria-label]="i18n.t('game.maxxen.table')"
        >
          <div
            class="felt"
            [class.felt--mex]="isMex() && !hit()"
            [class.felt--shake]="shaking() && !hit()"
          >
            <p class="meta mex__meta">
              {{ metaText() }}
              @if (throwPips().length > 1) {
                <span class="throws" aria-hidden="true">
                  @for (used of throwPips(); track $index) {
                    <i [class.throws__used]="used"></i>
                  }
                </span>
              }
            </p>

            @if (hit(); as hit) {
              <div class="hit" aria-hidden="true" [class.hit--out]="hit.lives === 0">
                <dg-avatar [name]="nameOf(hit.seat)" [bot]="isBot(hit.seat)" [seat]="hit.seat" />
                <span class="hit__loss">-{{ hit.loss }}</span>
                @if (hit.lives > 0) {
                  <dg-die class="hit__mark" [value]="hit.lives" />
                } @else {
                  <svg class="hit__cross" viewBox="0 0 100 100" focusable="false">
                    <path d="M14 14L86 86M86 14L14 86" />
                  </svg>
                }
              </div>
            } @else {
              @if (isMex()) {
                <span class="rays" aria-hidden="true"></span>
                @for (spark of sparks; track spark) {
                  <i class="spark" aria-hidden="true" [style.--i]="spark"></i>
                }
              }
              <div class="middle">
                <div
                  class="tray"
                  [class.tray--ready]="myTurn() && !table().dice"
                  [class.tray--shaking]="sending()"
                >
                  @for (die of table().dice ?? [null, null]; track $index) {
                    <span class="tray__die"><dg-die [value]="die" [roll]="rolls()" /></span>
                  }
                </div>
                @if (isMex()) {
                  <strong class="tray__mex" aria-hidden="true">MEX!</strong>
                } @else {
                  @for (total of totals(); track total.roll) {
                    <span class="tray__total" aria-hidden="true">{{ total.score }}</span>
                  }
                }
              </div>
            }
            <p class="message mex__message" [class.message--empty]="!message()" aria-live="polite">
              {{ message() }}
            </p>
          </div>

          @if (!done()) {
            <div class="actions">
              @if (myTurn()) {
                <button type="button" class="button actions__main" (click)="send('throw')">
                  {{ i18n.t(state.canStop ? 'game.maxxen.throwAgain' : 'game.maxxen.throw') }}
                </button>
                @if (state.canStop) {
                  <button type="button" class="button button--secondary" (click)="send('stop')">
                    {{ i18n.t('game.maxxen.stop', { score: scoreText(myScore()) }) }}
                  </button>
                }
              }
            </div>
          }
        </div>

        <details class="help mex__help">
          <summary>{{ i18n.t('game.maxxen.help') }}</summary>
          <p>{{ i18n.t('game.maxxen.help.score') }}</p>
          <p>{{ i18n.t('game.maxxen.help.round') }}</p>
          <p>
            {{
              i18n.text(
                state.settings.mex === 'double'
                  ? 'game.maxxen.help.livesDouble'
                  : 'game.maxxen.help.lives'
              )
            }}
          </p>
        </details>
      </div>
    }
  `,
})
export class Maxxen {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);
  protected readonly sparks = Array.from({ length: 16 }, (_, index) => index);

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

  protected readonly state = computed(() => this.view() as MaxxenView | undefined);
  private readonly announcement = signal('');
  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      round: state?.round ?? 0,
      players: state?.players ?? [],
      dice: state?.dice ?? null,
      seat: state?.turnSeat ?? null,
    };
  });
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    () => {
      this.announcement.set('');
      this.hit.set(null);
      this.shaking.set(false);
    },
  );
  protected readonly table = this.playback.table;
  /** Afgelopen, en alle zetten zijn getoond. */
  protected readonly done = computed(() => !!this.result() && !this.playback.playing());

  /** Telt de worpen die we zagen: bij elke nieuwe rollen de stenen. */
  protected readonly rolls = signal(0);
  /** Jouw zet is onderweg naar de server. */
  protected readonly sending = signal(false);
  /** De tafel dreunt even na. */
  protected readonly shaking = signal(false);
  /** De speler die net levens verliest; staat groot op tafel. */
  protected readonly hit = signal<{ seat: number; loss: number; lives: number } | null>(null);

  /** Tot vijf spelers op een rij, daarboven twee rijen. */
  protected readonly columns = computed(() => {
    const count = this.table().players.length;
    return count > 5 ? Math.ceil(count / 2) : count;
  });
  /** De worp op tafel als getal; een lijst van hooguit een, zodat elke worp opnieuw binnenploft. */
  protected readonly totals = computed(() => {
    const { dice, players, seat } = this.table();
    const score = players.find((player) => player.seat === seat)?.score ?? null;
    return dice && score !== null ? [{ roll: this.rolls(), score }] : [];
  });
  /** Per worp die mag: is hij al gedaan? */
  protected readonly throwPips = computed(() => {
    const state = this.state();
    if (!state || this.playback.playing() || state.phase === 'over') {
      return [];
    }
    const throws = state.players.find((player) => player.seat === state.turnSeat)?.throws ?? 0;
    return Array.from({ length: state.limit }, (_, index) => index < throws);
  });

  protected readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  protected readonly myScore = computed(
    () => this.table().players.find((player) => player.seat === this.mySeatNo())?.score ?? null,
  );
  protected readonly isMex = computed(() => {
    const dice = this.table().dice;
    return dice?.[0] === 2 && dice[1] === 1;
  });

  protected readonly players = computed(() => {
    const table = this.table();
    const scores = table.players.flatMap((player) => player.score ?? []);
    const lowest = scores.length > 1 ? Math.min(...scores) : null;
    const tie = table.players.some((player) => player.lives > 0 && !player.playing);
    return table.players.map((player) => ({
      seat: player.seat,
      name: this.nameOf(player.seat),
      bot: this.isBot(player.seat),
      me: player.seat === this.mySeatNo(),
      lives: player.lives,
      turn: table.seat === player.seat,
      lowest: player.score !== null && player.score === lowest,
      deciding: tie && player.playing,
      score: this.scoreText(player.score),
      spoken:
        player.lives === 0
          ? this.i18n.t('game.maxxen.out')
          : this.i18n.t('game.maxxen.spoken', { lives: player.lives }),
    }));
  });

  protected readonly metaText = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    const round = this.i18n.t('game.maxxen.meta', { round: this.table().round });
    if (this.playback.playing() || state.phase === 'over') {
      return round;
    }
    return `${round}, ${this.i18n.t(
      state.tie
        ? 'game.maxxen.meta.tie'
        : state.limitFixed
          ? 'game.maxxen.meta.limit'
          : 'game.maxxen.meta.starter',
      { limit: state.limit },
    )}`;
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.playback.playing()) {
      return this.announcement();
    }
    if (!state || state.turnSeat !== this.mySeatNo()) {
      return '';
    }
    if (state.tie) {
      return this.i18n.t('game.maxxen.tieTurn');
    }
    const throws = state.players.find((player) => player.seat === this.mySeatNo())?.throws ?? 0;
    return state.canStop
      ? this.i18n.t('game.maxxen.again', {
          score: this.scoreText(this.myScore()),
          left: state.limit - throws,
        })
      : this.i18n.t(state.limitFixed ? 'game.maxxen.turn' : 'game.maxxen.start', {
          limit: state.limit,
        });
  });

  protected scoreText(score: number | null): string {
    return score === null ? '' : score === MEX ? 'Mex' : String(score);
  }

  protected async send(type: 'throw' | 'stop'): Promise<void> {
    if (!this.myTurn()) {
      return;
    }
    this.sending.set(type === 'throw');
    try {
      await this.submit()({ type });
    } finally {
      this.sending.set(false);
    }
    afterNextRender(
      () => {
        if (!document.activeElement || document.activeElement === document.body) {
          this.board()?.nativeElement.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  protected isBot(seatNo: number): boolean {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.kind === 'bot';
  }

  protected nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  private changePlayer(seat: number, change: Partial<PlayerView>): void {
    this.playback.update((table) => ({
      ...table,
      seat,
      players: table.players.map((player) =>
        player.seat === seat ? { ...player, ...change } : player,
      ),
    }));
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const seat = event['seat'] as number;
    const you = seat === this.mySeatNo();
    const say = (key: string, params: Record<string, string | number> = {}): void =>
      this.announcement.set(
        this.i18n.t(`game.maxxen.event.${key}${you ? '.you' : ''}` as TranslationKey, {
          name: this.nameOf(seat),
          ...params,
        }),
      );

    this.hit.set(null);
    this.shaking.set(false);
    switch (event.type) {
      case 'roundStarted': {
        const starter = event['starter'] as number;
        this.playback.update((table) => ({
          round: event['round'] as number,
          dice: null,
          seat: starter,
          players: table.players.map((player) => ({
            ...player,
            score: null,
            throws: 0,
            playing: player.lives > 0,
          })),
        }));
        this.announcement.set(
          starter === this.mySeatNo()
            ? this.i18n.t('game.maxxen.event.starts.you')
            : this.i18n.t('game.maxxen.event.starts', { name: this.nameOf(starter) }),
        );
        return this.playback.pause(800);
      }
      case 'thrown': {
        const score = event['score'] as number;
        this.changePlayer(seat, { score, throws: event['throws'] as number });
        this.playback.update((table) => ({ ...table, dice: event['dice'] as readonly number[] }));
        this.rolls.update((rolls) => rolls + 1);
        this.fx.play('dice');
        say(score === MEX ? 'mex' : 'thrown', { score });
        if (score === MEX) {
          this.shaking.set(true);
          await this.playback.pause(430);
          this.fx.play('boom');
          this.fx.play('magic');
          return this.playback.pause(1570);
        }
        // Je laatste worp blijft langer liggen, want daarna is de volgende aan de beurt.
        return this.playback.pause(you ? (event['done'] ? 1600 : 700) : 1100);
      }
      case 'stopped':
        this.changePlayer(seat, {});
        this.fx.play('place');
        say('stopped', { score: this.scoreText(event['score'] as number) });
        return this.playback.pause(you ? 300 : 700);
      case 'tied': {
        const seats = event['seats'] as readonly number[];
        this.announcement.set(
          this.i18n.t('game.maxxen.event.tied', {
            names: new Intl.ListFormat(this.i18n.lang()).format(
              seats.map((other) => this.nameOf(other)),
            ),
          }),
        );
        await this.playback.pause(2000);
        this.playback.update((table) => ({
          ...table,
          dice: null,
          players: table.players.map((player) => ({
            ...player,
            score: null,
            throws: 0,
            playing: seats.includes(player.seat),
          })),
        }));
        return;
      }
      case 'lost': {
        const lives = event['lives'] as number;
        this.changePlayer(seat, { lives });
        this.hit.set({ seat, lives, loss: event['loss'] as number });
        this.fx.play(lives === 0 ? 'boom' : 'bad');
        say(lives === 0 ? 'out' : 'lost', { loss: event['loss'] as number });
        return this.playback.pause(2000);
      }
    }
  }
}
