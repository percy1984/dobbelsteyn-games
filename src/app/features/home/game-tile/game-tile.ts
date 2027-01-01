import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameInfo } from '../../../core/games/game-catalog';
import { I18n } from '../../../core/i18n/i18n';

/** Tegel van één game: klikbaar als de game speelbaar is, anders grijs en niet klikbaar. */
@Component({
  imports: [NgOptimizedImage, NgTemplateOutlet, RouterLink],
  selector: 'dg-game-tile',
  styleUrl: './game-tile.scss',
  templateUrl: './game-tile.html',
})
export class GameTile {
  protected readonly i18n = inject(I18n);
  readonly game = input.required<GameInfo>();
  /** De bovenste tegels laden meteen; de rest pas als je scrolt. */
  readonly priority = input(false);

  protected readonly name = computed(() => this.i18n.gameName(this.game().slug));
  protected readonly subtitle = computed(() => this.i18n.gameSubtitle(this.game().slug));

  /** De aangetikte doos groeit door naar de spelpagina. */
  protected readonly picked = signal(false);

  /** Met hoeveel je kunt spelen, bijvoorbeeld "2-8 spelers". */
  protected readonly players = computed(() => {
    const [min, max] = this.game().players;
    return max === 1
      ? this.i18n.t('tile.solo')
      : this.i18n.t('tile.players', { count: min === max ? min : `${min}-${max}` });
  });

  /** Eerste letters als tijdelijke illustratie, tot er echte tegelontwerpen zijn. */
  protected readonly initials = computed(() =>
    this.name()
      .split(/[\s-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join(''),
  );
}
