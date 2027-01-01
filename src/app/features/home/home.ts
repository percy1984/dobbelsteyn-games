import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, pattern, required, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { GAMES, GameInfo, gameInfo } from '../../core/games/game-catalog';
import { I18n } from '../../core/i18n/i18n';
import { LastLobby } from '../../core/lobby/last-lobby';
import { PlayerPrefs } from '../../core/player/player-prefs';
import { Avatar } from '../../shared/avatar/avatar';
import { ArrangeGames } from './arrange-games';
import { SeasonBanner } from '../../shared/season/season-banner';
import { SeasonSky } from '../../shared/season/season-sky';
import { GameTile } from './game-tile/game-tile';
import { InstallButton } from './install-button';

/** De filters boven de spellenkast, met wat erbij hoort. */
const FILTERS = {
  all: () => true,
  duo: (game: GameInfo) => game.players[0] <= 2 && game.players[1] >= 2,
  group: (game: GameInfo) => game.players[1] >= 4,
  cards: (game: GameInfo) => game.kind === 'cards',
  board: (game: GameInfo) => game.kind === 'board',
  dice: (game: GameInfo) => game.kind === 'dice',
  puzzle: (game: GameInfo) => game.kind === 'puzzle',
} as const;
type Filter = keyof typeof FILTERS;

/** De spellenkast: verder spelen, een code invullen of een spel uit de kast pakken. */
@Component({
  imports: [
    ArrangeGames,
    Avatar,
    FormField,
    GameTile,
    InstallButton,
    SeasonBanner,
    SeasonSky,
    NgOptimizedImage,
    RouterLink,
  ],
  selector: 'dg-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly i18n = inject(I18n);
  protected readonly prefs = inject(PlayerPrefs);
  private readonly router = inject(Router);
  private readonly lastLobby = inject(LastLobby);

  protected readonly filters = Object.keys(FILTERS) as Filter[];
  protected readonly filter = signal<Filter>('all');
  /** In je eigen volgorde; spellen die er later bij kwamen, staan achteraan. */
  private readonly ordered = computed(() => {
    const order = this.prefs.gameOrder();
    const place = (game: GameInfo) => order.indexOf(game.slug) + 1 || GAMES.length + 1;
    return [...GAMES].sort((a, b) => place(a) - place(b));
  });
  protected readonly games = computed(() => this.ordered().filter(FILTERS[this.filter()]));
  /** Ben je de volgorde aan het aanpassen? Dan staan alle spellen er, zonder filter. */
  protected readonly arranging = signal(false);

  /** Het spel dat nog loopt, met de tegelafbeelding erbij. */
  protected readonly resume = computed(() => {
    const lobby = this.lastLobby.lobby();
    return lobby && { code: lobby.code, game: lobby.game, image: gameInfo(lobby.game)?.image };
  });

  protected readonly codeModel = signal({ code: '' });
  protected readonly codeForm = form(this.codeModel, (path) => {
    required(path.code);
    pattern(path.code, /^\s*[A-Za-z]{4,5}\s*$/);
  });

  constructor() {
    void this.lastLobby.refresh();
  }

  protected toggleArranging(): void {
    this.filter.set('all');
    this.arranging.update((on) => !on);
  }

  protected openCode(event: Event): void {
    event.preventDefault();
    submit(this.codeForm, async () => {
      await this.router.navigate(['/lobby', this.codeModel().code.trim().toUpperCase()]);
    });
  }
}
