import { Component, input } from '@angular/core';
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
    <div class="ground"></div>
    <div class="fighter attack attack--{{ fight().attacker }}">
      <dg-chess-piece [kind]="fight().attacker" [color]="fight().color" [armed]="true" />
    </div>
    <div class="fighter victim">
      <div class="defeat defeat--{{ fight().victim }}">
        <dg-chess-piece
          class="mirror"
          [kind]="fight().victim"
          [color]="fight().color === 'w' ? 'b' : 'w'"
          [armed]="true"
        />
      </div>
    </div>
    <svg class="effect effect--{{ fight().attacker }}" viewBox="0 0 100 100">
      @switch (fight().attacker) {
        @case ('b') {
          <circle class="orb" cx="42" cy="50" r="5" />
        }
        @case ('q') {
          <path class="bolt" d="M43 40l10 8-5 4 13 6-8 3 14 8" />
        }
      }
      <path
        class="impact"
        d="M70 42l4 9 9-5-4 10 10 4-10 4 4 10-9-5-4 9-4-9-9 5 4-10-10-4 10-4-4-10 9 5z"
      />
    </svg>
  `,
})
export class FightScene {
  readonly fight = input.required<Fight>();
}
