import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Fx, FxKind } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';
import { HoldPad } from './hold-pad';
import { NightScreen } from './night-screen';
import { RoleEmblem } from './role-emblem';
import { Storyteller } from './storyteller';
import { Fallen, Mood, VillageScene } from './village-scene';
import { VoteHistory } from './vote-history';
import { Role, WolvenuurView } from './wolvenuur.models';

const ABSTAIN = -1;

/**
 * Geluid bij het begin van een fase, op elke telefoon hetzelfde. 's Nachts blijft het stil: een geluid of
 * trilling op een telefoon zou verraden wie er wakker is.
 */
const PHASE_FX: Partial<Record<WolvenuurView['phase'], FxKind>> = { vote: 'tick', verdict: 'boom' };

/** Het dorp van Wolvenuur: je rol, de dag, de stemming en de uitslag. De nacht staat in `NightScreen`. */
@Component({
  selector: 'dg-wolvenuur',
  imports: [Avatar, HoldPad, NightScreen, RoleEmblem, VillageScene, VoteHistory],
  providers: [Storyteller],
  styleUrl: './wolvenuur.scss',
  template: `
    @if (view(); as view) {
      @if (view.phase === 'night' && !view.paused) {
        <dg-night-screen
          [awake]="view.awake"
          [names]="names()"
          [bots]="bots()"
          [needsSound]="needsSound()"
          (pick)="send('pick', $event)"
          (unlock)="unlock()"
        />
      }
      <div class="village village--{{ mood() }}" [class.village--over]="view.phase === 'over'">
        <div class="scene" [class.scene--tall]="fallen() || view.phase === 'over'">
          <dg-village-scene [mood]="mood()" [fallen]="fallen()" />
          @if (clock(); as clock) {
            <p class="village__clock" [class.village__clock--soon]="soon()" role="timer">
              {{ clock }}
            </p>
          }
          <p class="village__message" role="status">{{ message() }}</p>
        </div>

        @if (view.phase === 'vote' && alive()) {
          <fieldset class="ballot">
            <legend>{{ i18n.t('game.wolvenuur.vote.legend') }}</legend>
            @for (seat of ballot(); track seat) {
              <button
                type="button"
                class="ballot__choice"
                [attr.aria-pressed]="view.myVote === seat"
                [disabled]="disabled()"
                (click)="send('vote', seat)"
              >
                @if (seat === abstain) {
                  <span class="blank" aria-hidden="true"></span>
                  {{ i18n.t('game.wolvenuur.blank') }}
                } @else {
                  <dg-avatar [name]="name(seat)" [bot]="bots().has(seat)" [seat]="seat" />
                  {{ name(seat) }}
                }
              </button>
            }
          </fieldset>
        }

        @if (view.last?.votes?.length && (view.phase === 'verdict' || view.phase === 'over')) {
          <ul class="votes" [attr.aria-label]="i18n.t('game.wolvenuur.votes')">
            @for (vote of view.last!.votes; track vote.seat) {
              <li
                class="vote"
                [class.vote--hit]="vote.target !== null && vote.target === view.last!.seat"
                [style.--i]="$index"
              >
                <dg-avatar
                  [name]="name(vote.seat)"
                  [bot]="bots().has(vote.seat)"
                  [seat]="vote.seat"
                />
                <span>
                  {{ name(vote.seat) }} →
                  <strong>{{
                    vote.target === null ? i18n.t('game.wolvenuur.blank') : name(vote.target)
                  }}</strong>
                </span>
              </li>
            }
          </ul>
        }

        @if (view.rounds.length) {
          <dg-vote-history [history]="view.rounds" [players]="view.players" [names]="names()" />
        }

        <ul
          class="players"
          [class.players--crowd]="columns() > 5"
          [style.--cols]="columns()"
          [attr.aria-label]="i18n.t('game.wolvenuur.players')"
        >
          @for (player of view.players; track player.seat) {
            <li
              class="player"
              [class.player--out]="!player.alive"
              [class.player--me]="player.seat === mySeatNo()"
            >
              <span class="home" aria-hidden="true">
                <dg-avatar
                  [name]="name(player.seat)"
                  [bot]="bots().has(player.seat)"
                  [seat]="player.seat"
                />
                @if (player.role; as role) {
                  <dg-role-emblem class="player__emblem" [role]="role" />
                } @else if (player.alive && view.voted.includes(player.seat)) {
                  <span class="ballot-note"></span>
                }
              </span>
              <span class="player__name">{{ name(player.seat) }}</span>
              <span class="player__note">{{ note(player) }}</span>
            </li>
          }
        </ul>

        @if (view.phase !== 'over') {
          <section class="role" [attr.aria-label]="i18n.t('game.wolvenuur.role.title')">
            <div class="role__card" [class.role__card--open]="showRole()">
              <div class="role__turn">
                <div class="role__face role__face--back">
                  @if (!showRole()) {
                    <p class="role__hidden">
                      <svg viewBox="0 0 48 48" aria-hidden="true">
                        <circle
                          cx="24"
                          cy="24"
                          r="22"
                          fill="#0e1430"
                          stroke="#c9a04e"
                          stroke-width="2"
                        />
                        <path d="M30 9a16 16 0 1 0 9 22A14 14 0 0 1 30 9z" fill="#ffe0a0" />
                        <path d="M33 15l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#fff" />
                      </svg>
                      {{ i18n.t('game.wolvenuur.role.hidden') }}
                    </p>
                  }
                </div>
                <div class="role__face role__face--front">
                  @if (showRole()) {
                    <dg-role-emblem class="role__emblem" [role]="view.myRole" />
                    <div>
                      <h2>{{ roleName(view.myRole) }}</h2>
                      <p>{{ i18n.text('game.wolvenuur.role.' + view.myRole + '.text') }}</p>
                    </div>
                  }
                </div>
              </div>
            </div>
            <dg-hold-pad [label]="i18n.t('game.wolvenuur.hold.role')" [(open)]="showRole" />
          </section>
        }

        @if (canBeReady()) {
          <button
            type="button"
            class="button button--big button--wide village__ready"
            [disabled]="disabled() || (view.phase === 'roles' && !roleSeen())"
            (click)="send('ready')"
          >
            {{
              i18n.t(
                view.phase === 'roles' ? 'game.wolvenuur.ready.role' : 'game.wolvenuur.ready.vote'
              )
            }}
          </button>
        }
        @if (view.phase === 'roles' || view.phase === 'day') {
          <p class="village__hint">
            {{ i18n.t('game.wolvenuur.ready.count', { count: readyCount(), total: readyTotal() }) }}
          </p>
        }

        @if (view.phase !== 'over' && view.voice !== null) {
          <section class="voice" [attr.aria-label]="i18n.t('game.wolvenuur.voice.title')">
            @if (isVoice()) {
              <p>{{ i18n.t('game.wolvenuur.voice.you') }}</p>
              <button type="button" class="button button--secondary" (click)="testSound()">
                {{ i18n.t(needsSound() ? 'game.wolvenuur.sound.on' : 'game.wolvenuur.sound.test') }}
              </button>
            } @else {
              <p>{{ i18n.t('game.wolvenuur.voice.other', { name: name(view.voice) }) }}</p>
              <button
                type="button"
                class="button button--secondary"
                [disabled]="disabled()"
                (click)="takeVoice()"
              >
                {{ i18n.t('game.wolvenuur.voice.take') }}
              </button>
            }
          </section>
        }

        <details class="help">
          <summary>{{ i18n.t('game.wolvenuur.help') }}</summary>
          <p>{{ i18n.t('game.wolvenuur.help.night') }}</p>
          <p>{{ i18n.t('game.wolvenuur.help.day') }}</p>
          <p>{{ i18n.t('game.wolvenuur.help.win') }}</p>
          <ul>
            @for (card of view.deck; track card.role) {
              <li>
                <strong>{{ card.count }}× {{ roleName(card.role) }}</strong
                >: {{ i18n.text('game.wolvenuur.role.' + card.role + '.text') }}
              </li>
            }
          </ul>
        </details>
      </div>
    }
  `,
})
export class Wolvenuur {
  protected readonly i18n = inject(I18n);
  private readonly storyteller = inject(Storyteller);

  readonly view = input<WolvenuurView>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  protected readonly abstain = ABSTAIN;
  protected readonly showRole = signal(false);
  /** Pas klaar als je je rol echt gezien hebt. */
  protected readonly roleSeen = signal(false);
  private readonly now = signal(Date.now());

  protected readonly names = computed(
    () => new Map(this.seats().map((seat) => [seat.seatNo, seat.name])),
  );
  protected readonly bots = computed(
    () =>
      new Set(
        this.seats()
          .filter((seat) => seat.kind === 'bot')
          .map((seat) => seat.seatNo),
      ),
  );
  /** Zoveel huizen naast elkaar dat ook achttien spelers in beeld passen. */
  protected readonly columns = computed(() => {
    const count = this.view()?.players.length ?? 0;
    return count <= 5 ? 5 : count <= 8 ? 4 : count <= 10 ? 5 : 6;
  });
  protected readonly mood = computed<Mood>(() => {
    const view = this.view();
    return !view || view.paused
      ? 'roles'
      : view.phase === 'over'
        ? (view.winner ?? 'day')
        : view.phase;
  });
  /** Wie er net uit ging. Dat is op dit moment voor iedereen bekend. */
  protected readonly fallen = computed<Fallen | null>(() => {
    const view = this.view();
    const seat = view?.last?.seat ?? null;
    if (!view?.last || seat === null || view.paused || !['dawn', 'verdict'].includes(view.phase)) {
      return null;
    }
    return {
      seat,
      name: this.name(seat),
      bot: this.bots().has(seat),
      by: view.last.type,
      role: view.players.find((player) => player.seat === seat)?.role ?? null,
    };
  });
  protected readonly alive = computed(
    () => !!this.view()?.players.find((player) => player.seat === this.mySeatNo())?.alive,
  );
  protected readonly isVoice = computed(() => this.view()?.voice === this.mySeatNo());
  protected readonly needsSound = computed(() => this.isVoice() && !this.storyteller.unlocked());

  private readonly endsAt = computed(() => {
    const view = this.view();
    return view?.remaining == null || view.paused ? null : Date.now() + view.remaining;
  });
  protected readonly clock = computed(() => {
    const endsAt = this.endsAt();
    if (endsAt === null) {
      return '';
    }
    const seconds = Math.max(0, Math.ceil((endsAt - this.now()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  /** De laatste tien tellen van de stemming. */
  protected readonly soon = computed(() => {
    const endsAt = this.endsAt();
    return endsAt !== null && this.view()?.phase === 'vote' && endsAt - this.now() < 10_000;
  });

  protected readonly ballot = computed(() => [
    ...(this.view()?.players ?? [])
      .filter((player) => player.alive && player.seat !== this.mySeatNo())
      .map((player) => player.seat),
    ABSTAIN,
  ]);

  protected readonly canBeReady = computed(() => {
    const view = this.view();
    return (
      !!view &&
      !view.ready.includes(this.mySeatNo()) &&
      (view.phase === 'roles' || (view.phase === 'day' && this.alive()))
    );
  });

  /** De mensen die mee moeten doen; bots zijn altijd klaar. */
  private readonly expected = computed(() => {
    const view = this.view();
    const dead = new Set(view?.players.filter((p) => !p.alive).map((p) => p.seat));
    return this.seats()
      .filter(
        (seat) => seat.kind === 'human' && (view?.phase === 'roles' || !dead.has(seat.seatNo)),
      )
      .map((seat) => seat.seatNo);
  });
  protected readonly readyTotal = computed(() => this.expected().length);
  protected readonly readyCount = computed(
    () => this.expected().filter((seat) => this.view()?.ready.includes(seat)).length,
  );

  protected readonly message = computed(() => {
    const view = this.view();
    if (!view) {
      return '';
    }
    if (view.paused) {
      return this.i18n.t('game.wolvenuur.paused', { name: this.name(view.voice) });
    }
    if (view.phase === 'over') {
      return `${this.lastText(view)} ${this.i18n.text('game.wolvenuur.over.' + view.winner)}`.trim();
    }
    if (view.phase === 'dawn' || view.phase === 'verdict') {
      return this.lastText(view);
    }
    return this.i18n.text('game.wolvenuur.phase.' + view.phase);
  });

  private lastCue = 0;

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 500);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    const fx = inject(Fx);
    let phase: WolvenuurView['phase'] | undefined;
    effect(() => {
      const view = this.view();
      if (view && view.phase !== phase) {
        // Bij binnenkomst is er niets gebeurd.
        const sound = phase
          ? view.phase === 'dawn' && view.last?.seat != null
            ? 'bad'
            : PHASE_FX[view.phase]
          : undefined;
        phase = view.phase;
        if (sound) {
          fx.play(sound);
        }
      }
    });
    effect(() => {
      if (this.showRole()) {
        this.roleSeen.set(true);
      }
    });
    effect(() => {
      const cues = this.view()?.cues ?? [];
      untracked(() => {
        for (const cue of cues.filter((item) => item.id > this.lastCue)) {
          this.lastCue = cue.id;
          const text = this.i18n
            .text('game.wolvenuur.say.' + cue.key)
            .replace('{name}', this.name(cue.seat));
          void this.storyteller.say(cue.key, text, this.i18n.lang());
        }
      });
    });
  }

  protected name(seat: number | null): string {
    return seat === null ? '' : (this.names().get(seat) ?? '');
  }

  protected roleName(role: Role): string {
    return this.i18n.text('game.wolvenuur.role.' + role);
  }

  protected note(player: WolvenuurView['players'][number]): string {
    const view = this.view();
    if (player.role) {
      return this.roleName(player.role);
    }
    if (!player.alive) {
      return this.i18n.t('game.wolvenuur.out');
    }
    return view?.voted.includes(player.seat) ? this.i18n.t('game.wolvenuur.voted') : '';
  }

  protected send(type: 'pick' | 'vote' | 'ready', target?: number): void {
    this.storyteller.unlock();
    void this.submit()({ type, target });
  }

  protected unlock(): void {
    this.storyteller.unlock();
  }

  protected testSound(): void {
    this.storyteller.unlock();
    void this.storyteller.say('test', this.i18n.t('game.wolvenuur.say.test'), this.i18n.lang());
  }

  protected takeVoice(): void {
    this.storyteller.unlock();
    void this.submit()({ type: 'voice' });
  }

  private lastText(view: WolvenuurView): string {
    if (!view.last) {
      return '';
    }
    const { type, seat } = view.last;
    const key =
      type === 'night'
        ? seat === null
          ? view.night === 1
            ? 'dawn.first'
            : 'dawn.quiet'
          : 'dawn.victim'
        : seat === null
          ? 'verdict.none'
          : 'verdict.out';
    return this.i18n.text('game.wolvenuur.say.' + key).replace('{name}', this.name(seat));
  }
}
