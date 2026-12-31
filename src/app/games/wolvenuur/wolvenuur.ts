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
import { I18n } from '../../core/i18n/i18n';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { HoldPad } from './hold-pad';
import { NightScreen } from './night-screen';
import { RoleEmblem } from './role-emblem';
import { Storyteller } from './storyteller';
import { VoteHistory } from './vote-history';
import { Role, WolvenuurView } from './wolvenuur.models';

const ABSTAIN = -1;

/** Het dorp van Wolvenuur: je rol, de dag, de stemming en de uitslag. De nacht staat in `NightScreen`. */
@Component({
  selector: 'dg-wolvenuur',
  imports: [HoldPad, NightScreen, RoleEmblem, VoteHistory],
  providers: [Storyteller],
  styleUrl: './wolvenuur.scss',
  template: `
    @if (view(); as view) {
      @if (view.phase === 'night' && !view.paused) {
        <dg-night-screen
          [awake]="view.awake"
          [names]="names()"
          [needsSound]="needsSound()"
          (pick)="send('pick', $event)"
          (unlock)="unlock()"
        />
      }
      <div class="village">
        <p class="village__message" role="status">{{ message() }}</p>
        @if (clock(); as clock) {
          <p class="village__clock" role="timer">{{ clock }}</p>
        }

        @if (view.last?.votes?.length && (view.phase === 'verdict' || view.phase === 'over')) {
          <ul class="votes" [attr.aria-label]="i18n.t('game.wolvenuur.votes')">
            @for (vote of view.last!.votes; track vote.seat) {
              <li>
                {{ name(vote.seat) }} →
                <strong>{{
                  vote.target === null ? i18n.t('game.wolvenuur.blank') : name(vote.target)
                }}</strong>
              </li>
            }
          </ul>
        }

        @if (view.rounds.length) {
          <dg-vote-history [history]="view.rounds" [players]="view.players" [names]="names()" />
        }

        <ul class="players" [attr.aria-label]="i18n.t('game.wolvenuur.players')">
          @for (player of view.players; track player.seat) {
            <li class="player" [class.player--out]="!player.alive">
              @if (player.role; as role) {
                <dg-role-emblem class="player__emblem" [role]="role" />
              }
              <span class="player__name">{{ name(player.seat) }}</span>
              <span class="player__note">{{ note(player) }}</span>
            </li>
          }
        </ul>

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
                {{ seat === abstain ? i18n.t('game.wolvenuur.blank') : name(seat) }}
              </button>
            }
          </fieldset>
        }

        @if (view.phase !== 'over') {
          <section class="role" [attr.aria-label]="i18n.t('game.wolvenuur.role.title')">
            <div class="role__card">
              @if (showRole()) {
                <dg-role-emblem class="role__emblem" [role]="view.myRole" />
                <div>
                  <h2>{{ roleName(view.myRole) }}</h2>
                  <p>{{ i18n.text('game.wolvenuur.role.' + view.myRole + '.text') }}</p>
                </div>
              } @else {
                <p class="role__hidden">{{ i18n.t('game.wolvenuur.role.hidden') }}</p>
              }
            </div>
            <dg-hold-pad [label]="i18n.t('game.wolvenuur.hold.role')" [(open)]="showRole" />
          </section>
        }

        @if (canBeReady()) {
          <button
            type="button"
            class="button village__ready"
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
