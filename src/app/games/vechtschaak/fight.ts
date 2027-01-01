import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { ChessPiece } from '../chess/chess-piece';
import { PieceColor, PieceKind } from '../chess/chess.models';

/** Een gevecht: wie er aanvalt en wie er verliest. Bij schaakmat is de verliezer de koning. */
export interface Fight {
  readonly attacker: PieceKind;
  readonly victim: PieceKind;
  /** De kleur van de aanvaller. */
  readonly color: PieceColor;
}

/** Zo lang duurt een gevecht; de animaties in `fight.scss` rekenen met dezelfde tijd. */
export const FIGHT_MS = 2600;
/** Wanneer de klap valt, voor het geluid. */
export const HIT_MS = FIGHT_MS * 0.45;

/**
 * Een gevecht, groot over het bord. Elke aanvaller heeft een aanval en elke verliezer een nederlaag; samen
 * geeft dat alle combinaties.
 */
@Component({
  selector: 'dg-fight',
  imports: [ChessPiece],
  styleUrl: './fight.scss',
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="lights"></div>
    <div class="crowd"></div>
    <div class="floor"></div>
    <div class="rays"></div>
    <div class="scene">
      <div class="fighter attack attack--{{ fight().attacker }}">
        <dg-chess-piece [kind]="fight().attacker" [color]="fight().color" [armed]="true" />
      </div>
      <div class="fighter victim">
        <div class="defeat defeat--{{ fight().victim }}">
          <dg-chess-piece class="mirror" [kind]="fight().victim" [color]="loser()" [armed]="true" />
        </div>
      </div>
      <svg class="effect" viewBox="0 0 100 100">
        @switch (fight().attacker) {
          @case ('b') {
            <circle class="orb" cx="42" cy="50" r="5" />
          }
          @case ('q') {
            <path class="bolt bolt--wide" d="M43 40l10 8-5 4 13 6-8 3 18 4" />
            <path class="bolt" d="M43 40l10 8-5 4 13 6-8 3 18 4" />
          }
          @case ('p') {
            <path class="slash" d="M44 46q24 2 40 22-22-12-40-22z" />
          }
          @case ('k') {
            <path class="slash" d="M52 24q36 12 30 56-4-40-30-56z" />
          }
        }
        <circle class="shock" cx="72" cy="60" r="9" />
        <circle class="shock shock--late" cx="72" cy="60" r="9" />
        <path
          class="sparks"
          d="M72 46v-7M82 50l5-5M86 60h7M82 70l5 5M72 74v7M62 70l-5 5M58 60h-7M62 50l-5-5"
        />
        <path
          class="impact"
          d="M70 42l4 9 9-5-4 10 10 4-10 4 4 10-9-5-4 9-4-9-9 5 4-10-10-4 10-4-4-10 9 5z"
        />
      </svg>
    </div>
    <div class="hud">
      <span class="hud__name">{{ i18n.t(attacker()) }}</span>
      <span class="hud__name">{{ i18n.t(victim()) }}</span>
      <span class="hud__bar"></span>
      <span class="hud__bar hud__bar--victim"></span>
    </div>
    <div class="flash"></div>
    <div class="curtain curtain--{{ fight().color }}"></div>
    <div class="curtain curtain--right curtain--{{ loser() }}"></div>
    <p class="versus">VS</p>
    <p class="word" [style.--word]="fight().victim === 'k' ? '3.25rem' : null">
      {{ i18n.t(fight().victim === 'k' ? 'game.vechtschaak.mate' : 'game.vechtschaak.fight.ko') }}
    </p>
  `,
})
export class FightScene {
  protected readonly i18n = inject(I18n);

  readonly fight = input.required<Fight>();

  protected readonly loser = computed<PieceColor>(() => (this.fight().color === 'w' ? 'b' : 'w'));
  protected readonly attacker = computed(() => `chess.piece.${this.fight().attacker}` as const);
  protected readonly victim = computed(() => `chess.piece.${this.fight().victim}` as const);
}
