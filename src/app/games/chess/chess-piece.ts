import { Component, input } from '@angular/core';
import { PieceColor, PieceKind } from './chess.models';

/**
 * Een schaakstuk als poppetje, eigen tekening. Met `armed` houdt het zijn wapen vast; dat is een eigen
 * groep (`.weapon`), zodat een gevecht het kan laten zwaaien.
 */
@Component({
  selector: 'dg-chess-piece',
  host: { 'aria-hidden': 'true', '[class.black]': "color() === 'b'" },
  styles: `
    :host {
      --fill: #fffaf0;
      --line: #22222b;
      --eye: #22222b;

      display: block;
    }

    :host(.black) {
      --fill: #34343f;
      --line: #0b0b10;
      --eye: #fffaf0;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .body {
      fill: var(--fill);
      stroke: var(--line);
      stroke-width: 4;
      stroke-linejoin: round;
      stroke-linecap: round;
    }

    /* Een lichte rand, zodat een zwart stuk ook op een donker veld opvalt. */
    :host(.black) .body {
      paint-order: stroke;
      filter: drop-shadow(0 0 1.5px #fffaf0);
    }

    .eyes {
      fill: var(--eye);
    }

    .detail {
      fill: none;
      stroke: var(--eye);
      stroke-width: 4;
      stroke-linecap: round;
    }

    .weapon {
      fill: none;
      stroke: #6b7280;
      stroke-width: 6;
      stroke-linecap: round;
      stroke-linejoin: round;
      transform-origin: 72px 66px;
    }

    .weapon .hilt {
      stroke: #8a5a1f;
    }

    .weapon .glow {
      stroke: none;
      fill: #f2b705;
    }

    .weapon .blade {
      stroke-width: 3;
      fill: #d5dae1;
    }
  `,
  template: `
    <svg viewBox="0 0 100 100" focusable="false">
      <!-- Een paard kijkt naar links; met een wapen kijkt het naar de kant van dat wapen. -->
      <g [attr.transform]="armed() && kind() === 'n' ? 'translate(100) scale(-1 1)' : null">
        <g class="body">
          @switch (kind()) {
            @case ('p') {
              <path d="M36 78q8-12 7-26h14q-1 14 7 26z" />
              <circle cx="50" cy="38" r="17" />
            }
            @case ('n') {
              <path d="M32 78q0-19 14-30l-14 7q-9-2-8-12l17-21-1-13 13 9q24 6 24 36 0 13-4 24z" />
            }
            @case ('b') {
              <path d="M37 78q7-9 6-22h14q-1 13 6 22z" />
              <path d="M50 14q22 19 17 35-3 9-17 9t-17-9q-5-16 17-35z" />
              <circle cx="50" cy="11" r="4" />
            }
            @case ('r') {
              <path d="M31 78l4-37h30l4 37z" />
              <path d="M27 42V18h11v8h7v-8h10v8h7v-8h11v24z" />
            }
            @case ('q') {
              <path d="M34 78q7-10 5-24h22q-2 14 5 24z" />
              <path d="M23 25l13 31h28l13-31-15 12-12-22-12 22z" />
              <circle cx="22" cy="22" r="4" />
              <circle cx="50" cy="12" r="4" />
              <circle cx="78" cy="22" r="4" />
            }
            @case ('k') {
              <path d="M50 27V7M42 14h16" />
              <path d="M34 78q7-10 5-22h22q-2 12 5 22z" />
              <path d="M50 32q-20-14-26 3-2 13 13 22h26q15-9 13-22-6-17-26-3z" />
            }
          }
          <path d="M25 92v-7q3-7 11-7h28q8 0 11 7v7z" />
        </g>
        @if (kind() === 'n') {
          <circle class="eyes" cx="45" cy="32" r="4" />
          <path class="detail" d="M66 34q6 12 4 28" />
        } @else {
          <g class="eyes" [attr.transform]="kind() === 'p' ? 'translate(0 -9)' : null">
            <circle cx="43" cy="47" r="3.5" />
            <circle cx="57" cy="47" r="3.5" />
          </g>
        }
        @if (kind() === 'r') {
          <path class="detail" d="M44 60q6 5 12 0" />
        }
      </g>
      @if (armed()) {
        <g class="weapon">
          @switch (kind()) {
            @case ('p') {
              <path class="blade" d="M72 66L94 32l4-2-1 5-21 34z" />
              <path class="hilt" d="M67 60l12 9M73 65l-6 8" />
            }
            @case ('n') {
              <path class="hilt" d="M72 68q10-2 12-12" />
              <path d="M80 56q8-6 12 4" />
            }
            @case ('b') {
              <path class="hilt" d="M76 90L80 34" />
              <circle class="glow" cx="81" cy="27" r="8" />
            }
            @case ('r') {
              <path class="hilt" d="M70 58h14" />
              <circle cx="90" cy="58" r="7" />
            }
            @case ('q') {
              <path class="hilt" d="M70 72L86 42" />
              <path class="glow" d="M89 24l3 8 8 1-6 6 2 8-7-4-7 4 2-8-6-6 8-1z" />
            }
            @case ('k') {
              <path class="hilt" d="M70 80L88 26" />
              <path class="blade" d="M84 26q14-14 22 6-10 8-18 6z" />
            }
          }
        </g>
      }
    </svg>
  `,
})
export class ChessPiece {
  readonly kind = input.required<PieceKind>();
  readonly color = input.required<PieceColor>();
  readonly armed = input(false);
}
