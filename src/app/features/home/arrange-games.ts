import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, inject, input, signal } from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { GameInfo } from '../../core/games/game-catalog';
import { I18n } from '../../core/i18n/i18n';
import { PlayerPrefs } from '../../core/player/player-prefs';

/**
 * De spellenkast in je eigen volgorde zetten: slepen (op een telefoon eerst even vasthouden, zodat je
 * ook nog kunt scrollen) of met de pijltjes. Elke verplaatsing is meteen bewaard op dit toestel.
 */
@Component({
  selector: 'dg-arrange-games',
  imports: [CdkDrag, CdkDropList],
  styleUrl: './arrange-games.scss',
  template: `
    <div class="bar">
      <p>{{ i18n.t('home.arrange.hint') }}</p>
      @if (prefs.gameOrder().length) {
        <button type="button" class="button button--small button--secondary" (click)="reset()">
          {{ i18n.t('home.arrange.reset') }}
        </button>
      }
    </div>
    <ul class="grid" cdkDropList cdkDropListOrientation="mixed" (cdkDropListDropped)="drop($event)">
      @for (game of games(); track game.slug) {
        <li
          class="box"
          cdkDrag
          [cdkDragStartDelay]="{ touch: 180, mouse: 0 }"
          [attr.data-game]="game.slug"
          (cdkDragStarted)="fx.play('pop')"
        >
          @if (game.image; as image) {
            <!-- Gewone img: NgOptimizedImage kan niet tegen het klonen tijdens het slepen. -->
            <img [src]="image" width="150" height="150" alt="" draggable="false" />
          }
          <span class="name">{{ i18n.gameName(game.slug) }}</span>
          <span class="arrows">
            <button
              type="button"
              [attr.aria-label]="i18n.t('home.arrange.earlier', { game: i18n.gameName(game.slug) })"
              [attr.aria-disabled]="$first"
              (click)="move($index, $index - 1)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <button
              type="button"
              [attr.aria-label]="i18n.t('home.arrange.later', { game: i18n.gameName(game.slug) })"
              [attr.aria-disabled]="$last"
              (click)="move($index, $index + 1)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </span>
        </li>
      }
    </ul>
    <p class="sr-only" aria-live="polite">{{ moved() }}</p>
  `,
})
export class ArrangeGames {
  protected readonly i18n = inject(I18n);
  protected readonly prefs = inject(PlayerPrefs);
  protected readonly fx = inject(Fx);

  readonly games = input.required<readonly GameInfo[]>();
  protected readonly moved = signal('');

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  protected move(from: number, to: number): void {
    const slugs = this.games().map((game) => game.slug);
    if (from === to || to < 0 || to >= slugs.length) {
      return;
    }
    const game = this.i18n.gameName(slugs[from]);
    moveItemInArray(slugs, from, to);
    this.prefs.setGameOrder(slugs);
    this.moved.set(this.i18n.t('home.arrange.moved', { game, place: to + 1 }));
    this.fx.play('place');
  }

  protected reset(): void {
    this.prefs.setGameOrder([]);
    this.moved.set('');
  }
}
