import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormField, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { gameInfo } from '../../core/games/game-catalog';
import { I18n } from '../../core/i18n/i18n';
import { LobbyApi } from '../../core/lobby/lobby-api';
import { BOT_STRENGTHS, PlayerPrefs, STRENGTH_LEVEL } from '../../core/player/player-prefs';
import { SeasonSky } from '../../shared/season/season-sky';
import { GameIntro } from '../guide/game-intro';
import { LobbyList } from './lobby-list';

/** Pagina van één game: meteen tegen bots spelen, een lobby voor vrienden maken of meedoen met een code. */
@Component({
  imports: [FormField, GameIntro, SeasonSky, LobbyList, NgOptimizedImage],
  selector: 'dg-game-page',
  styleUrl: './game-page.scss',
  templateUrl: './game-page.html',
})
export class GamePage {
  protected readonly i18n = inject(I18n);
  private readonly lobbyApi = inject(LobbyApi);
  private readonly router = inject(Router);

  /** Komt uit de route (`games/:slug`). */
  readonly slug = input.required<string>();

  protected readonly error = signal('');

  protected readonly prefs = inject(PlayerPrefs);
  protected readonly strengths = BOT_STRENGTHS;
  protected readonly game = computed(() => gameInfo(this.slug()));
  protected readonly bots = computed(() => this.game()?.bots);
  protected readonly players = computed(() => {
    const [min, max] = this.game()?.players ?? [2, 2];
    return this.i18n.t('tile.players', { count: min === max ? min : `${min}-${max}` });
  });
  protected readonly quickBusy = signal(false);
  protected readonly quickError = signal('');

  protected readonly createModel = signal({
    name: this.prefs.name(),
    visibility: 'public',
    pin: '',
  });
  protected readonly createForm = form(this.createModel, (path) => {
    required(path.name);
    maxLength(path.name, 20);
    pattern(path.pin, /^[A-Za-z0-9]{4}$/, {
      when: ({ valueOf }) => valueOf(path.visibility) === 'private' && valueOf(path.pin) !== '',
    });
  });

  protected readonly codeModel = signal({ code: '' });
  protected readonly codeForm = form(this.codeModel, (path) => {
    required(path.code);
    pattern(path.code, /^[A-Za-z]{4,5}$/);
  });

  protected createLobby(event: Event): void {
    event.preventDefault();
    this.error.set('');
    submit(this.createForm, async () => {
      const { name, visibility, pin } = this.createModel();
      try {
        this.prefs.setName(name);
        const lobby = await this.lobbyApi.create(this.slug(), name, visibility === 'private', pin);
        await this.router.navigate(['/lobby', lobby.code]);
      } catch (error) {
        this.error.set(this.i18n.errorMessage(error));
      }
    });
  }

  /** Eén tik en je zit aan tafel: een eigen lobby, bots erbij en starten. */
  protected async quickPlay(): Promise<void> {
    this.quickError.set('');
    this.quickBusy.set(true);
    try {
      const name = this.createModel().name.trim().slice(0, 20) || this.i18n.t('quick.player');
      const { code } = await this.lobbyApi.create(this.slug(), name, true, '');
      const level = STRENGTH_LEVEL[this.prefs.strength()];
      for (let bot = 0; bot < (this.bots() ?? 1); bot++) {
        await this.lobbyApi.addBot(code, level);
      }
      await this.lobbyApi.start(code);
      await this.router.navigate(['/lobby', code]);
    } catch (error) {
      this.quickError.set(this.i18n.errorMessage(error));
      this.quickBusy.set(false);
    }
  }

  protected openCode(event: Event): void {
    event.preventDefault();
    submit(this.codeForm, async () => {
      await this.router.navigate(['/lobby', this.codeModel().code.trim().toUpperCase()]);
    });
  }

  /** Vertaalde tekst bij een validatiefout van een veld. */
  protected validation(kind: string, field: 'name' | 'pin' | 'code'): string {
    if (kind === 'required') {
      return this.i18n.t('validation.required');
    }
    return this.i18n.t(
      field === 'name' ? 'validation.name' : field === 'pin' ? 'validation.pin' : 'validation.code',
    );
  }
}
