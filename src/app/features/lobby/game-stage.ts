import { NgComponentOutlet } from '@angular/common';
import { Component, Type, computed, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Fx } from '../../core/fx/fx';
import { GameLog } from '../../core/games/game-log';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { LobbyApi } from '../../core/lobby/lobby-api';
import { LobbyView, SeatView } from '../../core/lobby/lobby.models';
import {
  CARD_GAMES,
  FULL_WIDTH_GAMES,
  GAME_COMPONENTS,
  GAME_PREFERENCES,
  GameComponentInputs,
  LOBBY_CHAT_GAMES,
  OWN_PREFERENCES_BUTTON,
  WIDE_GAMES,
} from '../../games/game-components';
import { ChatLauncher } from '../chat/chat-launcher';
import { Avatar } from '../../shared/avatar/avatar';
import { Confetti } from '../../shared/confetti/confetti';
import { AwayNotice } from './away-notice';
import { GameLogPanel } from './game-log-panel';
import { PreferencesButton } from './preferences-button';

/**
 * Het speelscherm: laadt de component van de game, geeft die zijn eigen kijk op het spel en stuurt
 * zetten naar de server. Na afloop staat hier de uitslag, met "nog een keer" voor de maker.
 *
 * Een brede game (zie `WIDE_GAMES`) krijgt het hele scherm en moet daar zelf in passen: het
 * speelscherm vult dan de hoogte en scrollt niet. De chatknop staat als icoon rechtsboven; de game
 * laat daar een vakje van 2,75rem vrij. Heeft de game voorkeuren (zie `GAME_PREFERENCES`), dan staat
 * links daarvan een tandwiel en is het vakje 5,75rem breed.
 *
 * Bij een kaartspel (zie `CARD_GAMES`) staat op een breed scherm het log ernaast.
 */
@Component({
  imports: [
    Avatar,
    AwayNotice,
    ChatLauncher,
    Confetti,
    GameLogPanel,
    NgComponentOutlet,
    PreferencesButton,
    RouterLink,
  ],
  providers: [GameLog, GamePlayback],
  selector: 'dg-game-stage',
  styleUrl: './game-stage.scss',
  host: { '[class.fill]': 'fill()', '[class.scroll]': '!fill()' },
  template: `
    <section
      class="stage"
      [class.stage--turn]="myTurn()"
      [class.stage--compact]="compact()"
      [class.stage--full]="fullWidth()"
      aria-labelledby="stage-title"
    >
      <a class="icon-button stage__back" routerLink="/" [attr.aria-label]="i18n.t('nav.home')">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </a>
      <h1 id="stage-title">{{ i18n.gameName(lobby().game) }}</h1>
      <p
        class="stage__status"
        [class.stage__status--turn]="myTurn()"
        role="status"
        aria-live="polite"
        [textContent]="statusText()"
      ></p>

      <dg-away-notice
        [lobby]="lobby()"
        [compact]="fill()"
        (lobbyChange)="lobbyChange.emit($event)"
      />

      @if (component(); as game) {
        @if (lobby().status !== 'ended') {
          <div class="stage__game">
            <ng-container *ngComponentOutlet="game; inputs: inputs()" />
          </div>
        }
      } @else if (unavailable()) {
        <p class="alert" role="alert">{{ i18n.t('stage.unavailable') }}</p>
      }

      @if (error()) {
        <p class="alert" role="alert">{{ error() }}</p>
      }

      @if (hasPreferences()) {
        <dg-preferences-button class="stage__preferences" [game]="lobby().game" />
      }

      @if (hasChat()) {
        <div class="stage__chat">
          <dg-chat-launcher
            [lobby]="lobby()"
            [compact]="true"
            (lobbyChange)="lobbyChange.emit($event)"
          />
        </div>
      }

      @if ((lobby().result && !playback.busy()) || lobby().status === 'ended') {
        @if (wonByMe()) {
          <dg-confetti />
        }
        <div class="stage__actions" [class.stage__actions--won]="wonByMe()">
          @if (winners().length > 0) {
            <div class="podium">
              @for (seat of winners(); track seat.seatNo) {
                <dg-avatar [name]="seat.name" [bot]="seat.kind === 'bot'" [seat]="seat.seatNo" />
              }
            </div>
          }
          <p class="stage__outcome" aria-hidden="true">{{ statusText() }}</p>
          @if (lobby().me?.canManage) {
            <button class="button stage__again" type="button" (click)="rematch()">
              {{ i18n.t('result.rematch') }}
            </button>
          } @else {
            <p class="hint">{{ i18n.t('result.waiting') }}</p>
          }
          <a class="button button--secondary" routerLink="/" (click)="leave.emit()">{{
            i18n.t('result.home')
          }}</a>
        </div>
      }
    </section>
    @if (hasLog()) {
      <dg-game-log class="stage__log" />
    }
  `,
})
export class GameStage {
  protected readonly i18n = inject(I18n);
  private readonly lobbyApi = inject(LobbyApi);
  protected readonly playback = inject(GamePlayback);

  readonly lobby = input.required<LobbyView>();
  /** Een door de server bevestigde nieuwe staat; de pagina neemt hem direct over. */
  readonly lobbyChange = output<LobbyView>();
  /** De speler gaat weg uit de lobby (bijvoorbeeld naar het overzicht na afloop). */
  readonly leave = output<void>();

  protected readonly component = signal<Type<unknown> | null>(null);
  /**
   * Een brede game toont zijn eigen beurtmelding; de titel en de melding van het platform blijven
   * dan alleen voor schermlezers staan, tot er een uitslag is.
   */
  protected readonly compact = computed(
    () =>
      WIDE_GAMES.has(this.lobby().game) && !this.lobby().result && this.lobby().status !== 'ended',
  );
  /** Een brede game vult het scherm (zolang er een tafel te zien is). */
  protected readonly fill = computed(
    () => WIDE_GAMES.has(this.lobby().game) && this.lobby().status !== 'ended',
  );
  protected readonly fullWidth = computed(() => FULL_WIDTH_GAMES.has(this.lobby().game));
  protected readonly hasChat = computed(() => !LOBBY_CHAT_GAMES.has(this.lobby().game));
  protected readonly hasLog = computed(() => CARD_GAMES.has(this.lobby().game));
  /** Een tandwiel voor je eigen weergave, tenzij de game er zelf een heeft. */
  protected readonly hasPreferences = computed(() => {
    const { game, status } = this.lobby();
    return status !== 'ended' && game in GAME_PREFERENCES && !OWN_PREFERENCES_BUTTON.has(game);
  });
  private readonly log = inject(GameLog);
  private readonly fx = inject(Fx);
  protected readonly unavailable = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly inputs = computed<Record<string, unknown>>(() => {
    const lobby = this.lobby();
    const inputs: GameComponentInputs = {
      view: lobby.gameView,
      seats: lobby.seats,
      mySeatNo: lobby.me?.seatNo ?? -1,
      activeSeats: lobby.activeSeats ?? [],
      result: lobby.result ?? null,
      events: lobby.events ?? [],
      disabled: this.busy() || !!lobby.result,
      submit: this.submit,
    };
    return { ...inputs };
  });

  /** Jij bent aan zet, en alles wat daarvoor gebeurde is te zien geweest. */
  protected readonly myTurn = computed(() => {
    const { me, activeSeats, result, status, pollMs } = this.lobby();
    return (
      !!me &&
      status === 'playing' &&
      !result &&
      !pollMs &&
      !this.playback.busy() &&
      (activeSeats ?? []).includes(me.seatNo)
    );
  });
  /** De winnaars, zodra de laatste zet te zien is geweest. */
  protected readonly winners = computed<readonly SeatView[]>(() => {
    const { result, seats } = this.lobby();
    return result && !this.playback.busy()
      ? seats.filter((seat) => result.winners.includes(seat.seatNo))
      : [];
  });
  protected readonly wonByMe = computed(() =>
    this.winners().some((seat) => seat.seatNo === this.lobby().me?.seatNo),
  );
  /** Hoe het afliep, voor het geluid; null zolang er gespeeld wordt. */
  private readonly outcome = computed<'win' | 'lose' | 'coin' | null>(() => {
    const { result } = this.lobby();
    if (!result || this.playback.busy()) {
      return null;
    }
    return this.wonByMe() ? 'win' : result.winners.length > 0 ? 'lose' : 'coin';
  });

  protected readonly statusText = computed(() => {
    const lobby = this.lobby();
    const me = lobby.me?.seatNo;
    const name = (seatNo: number | undefined): string =>
      lobby.seats.find((seat) => seat.seatNo === seatNo)?.name ?? '';
    const names = (seatNos: readonly number[]): string =>
      new Intl.ListFormat(this.i18n.lang(), { type: 'conjunction' }).format(seatNos.map(name));

    if (lobby.status === 'ended') {
      return this.i18n.t('stage.ended');
    }
    if (this.playback.busy()) {
      return this.i18n.t('stage.playback');
    }
    if (lobby.result) {
      const winners = lobby.result.winners;
      const [winner] = winners;
      if (winner === undefined) {
        return this.i18n.t('result.draw');
      }
      if (winners.length > 1) {
        // Een gedeelde winst (gelijke stand of een team).
        return me !== undefined && winners.includes(me)
          ? this.i18n.t('result.win.together', {
              names: names(winners.filter((seatNo) => seatNo !== me)),
            })
          : this.i18n.t('result.win.others', { names: names(winners) });
      }
      return winner === me
        ? this.i18n.t('result.win.you')
        : this.i18n.t('result.win.other', { name: name(winner) });
    }
    if (lobby.pollMs) {
      // Een spel zonder beurten.
      return this.i18n.t('stage.noTurns');
    }
    const active = lobby.activeSeats ?? [];
    if (me !== undefined && active.includes(me)) {
      return this.i18n.t('stage.yourTurn');
    }
    return active.length > 1
      ? this.i18n.t('stage.waitingFor', { names: names(active) })
      : this.i18n.t('stage.turnOf', { name: name(active[0]) });
  });

  constructor() {
    // Een seintje als je aan de beurt bent: je kijkt niet de hele tijd naar je telefoon.
    effect(() => {
      if (this.myTurn()) {
        this.fx.play('turn');
      }
    });
    effect(() => {
      const outcome = this.outcome();
      if (outcome) {
        this.fx.play(outcome);
      }
    });
    effect(() => this.log.open(this.lobby().code));
    effect(() => {
      const loader = GAME_COMPONENTS[this.lobby().game];
      if (!loader) {
        this.unavailable.set(true);
        return;
      }
      void loader().then((type) => this.component.set(type));
    });
  }

  protected readonly submit = async (move: unknown): Promise<void> => {
    this.busy.set(true);
    this.error.set('');
    try {
      this.lobbyChange.emit(await this.lobbyApi.move(this.lobby().code, move));
    } catch (error) {
      // In een geheim spel mag een geluid nooit verraden wie er iets doet.
      if (this.hasChat()) {
        this.fx.play('bad');
      }
      this.error.set(this.i18n.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  };

  protected async rematch(): Promise<void> {
    this.error.set('');
    try {
      const lobby = await this.lobbyApi.rematch(this.lobby().code);
      this.lobbyChange.emit(lobby);
      // Alleen tegen bots? Dan is er niemand om op te wachten en begint het volgende potje meteen.
      const others = (lobby.seats ?? []).filter((seat) => seat.seatNo !== lobby.me?.seatNo);
      if (others.length > 0 && others.every((seat) => seat.kind === 'bot')) {
        this.lobbyChange.emit(await this.lobbyApi.start(lobby.code));
      }
    } catch (error) {
      this.error.set(this.i18n.errorMessage(error));
    }
  }
}
