import { Component, computed, input } from '@angular/core';
import { PieceColor, PieceKind } from './chess.models';

/**
 * Een schaakstuk als poppetje, eigen tekening: ivoor of ebbenhout, met licht van linksboven en een
 * schaduw op het bord. Met `armed` houdt het zijn wapen vast; dat is een eigen groep (`.weapon`), zodat
 * een gevecht het kan laten zwaaien. De schaduw (`.ground`) blijft liggen als het stuk wordt opgetild:
 * `--lift` (0 tot 1) zegt hoe hoog het hangt.
 */
@Component({
  selector: 'dg-chess-piece',
  host: { 'aria-hidden': 'true', '[class.black]': "color() === 'b'" },
  styles: `
    :host {
      --line: #40260f;
      --eye: #2c190a;
      --shine: 0.75;

      display: block;
    }

    :host(.black) {
      --line: #0c0a14;
      --eye: #ffe9b8;
      --shine: 0.3;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .ground {
      fill: #000;
      opacity: calc(0.36 - var(--lift, 0) * 0.14);
      transform: translate(calc(var(--lift, 0) * 9px), calc(var(--lift, 0) * 5px))
        scale(calc(1 + var(--lift, 0) * 0.12));
      transform-origin: 50px 93px;
      transition: transform 180ms ease-out;
    }

    .figure {
      transform: translateY(calc(var(--lift, 0) * -18px)) scale(calc(1 + var(--lift, 0) * 0.14));
      transform-origin: 50px 90px;
      transition: transform 200ms var(--dg-spring, ease-out);
    }

    .body {
      stroke: var(--line);
      stroke-width: 3.5;
      stroke-linejoin: round;
      stroke-linecap: round;
    }

    .gold {
      fill: #ffcf4d;
      stroke: var(--line);
      stroke-width: 3;
      stroke-linejoin: round;
    }

    .shine {
      fill: none;
      stroke: #fff;
      stroke-width: 4;
      stroke-linecap: round;
      opacity: var(--shine);
    }

    .eyes {
      fill: var(--eye);
    }

    .detail {
      fill: none;
      stroke: var(--eye);
      stroke-width: 3.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .weapon {
      fill: none;
      stroke: #59616f;
      stroke-width: 6;
      stroke-linecap: round;
      stroke-linejoin: round;
      transform-origin: 72px 66px;
    }

    .weapon .hilt {
      stroke: #8a4f1a;
      stroke-width: 7;
    }

    .weapon .glow {
      stroke: #fff6cf;
      stroke-width: 2.5;
      fill: #ffc21a;
    }

    .weapon .blade {
      stroke-width: 3;
      fill: #eef3fa;
    }

    @media (prefers-reduced-motion: reduce) {
      .ground,
      .figure {
        transition: none;
      }
    }
  `,
  template: `
    <svg viewBox="0 0 100 100" focusable="false">
      <!-- Elk stuk heeft dezelfde verlopen bij zich; dubbele namen zijn hier dus altijd gelijk. -->
      <defs>
        <linearGradient
          id="dg-chess-w"
          gradientUnits="userSpaceOnUse"
          x1="22"
          y1="30"
          x2="80"
          y2="52"
        >
          <stop offset="0" stop-color="#fffdf6" />
          <stop offset="0.5" stop-color="#fbeccb" />
          <stop offset="1" stop-color="#cf9f63" />
        </linearGradient>
        <linearGradient
          id="dg-chess-b"
          gradientUnits="userSpaceOnUse"
          x1="22"
          y1="30"
          x2="80"
          y2="52"
        >
          <stop offset="0" stop-color="#79749b" />
          <stop offset="0.45" stop-color="#443f5e" />
          <stop offset="1" stop-color="#201c31" />
        </linearGradient>
      </defs>
      <ellipse class="ground" cx="55" cy="93" rx="36" ry="7.5" />
      <!-- Een paard kijkt naar links; met een wapen kijkt het naar de kant van dat wapen. -->
      <g class="figure">
        <g [attr.transform]="armed() && kind() === 'n' ? 'translate(100) scale(-1 1)' : null">
          <g class="body" [attr.fill]="fill()">
            @switch (kind()) {
              @case ('p') {
                <path d="M36 77q9-12 8-27h12q-1 15 8 27z" />
                <rect x="34" y="46" width="32" height="8" rx="4" />
                <circle cx="50" cy="31" r="18.5" />
              }
              @case ('n') {
                <path
                  d="M30 77q-1-18 15-29l-13 7q-11-1-10-13l17-21-1-15 15 10q27 7 26 38-1 13-6 23z"
                />
              }
              @case ('b') {
                <path d="M36 77q9-10 8-22h12q-1 12 8 22z" />
                <path d="M50 12q26 20 19 37-3 7-19 7t-19-7q-7-17 19-37z" />
                <rect x="32" y="53" width="36" height="7" rx="3.5" />
                <circle cx="50" cy="9" r="5" />
              }
              @case ('r') {
                <path d="M31 77l4-34h30l4 34z" />
                <path d="M25 45V15h13v9h6.500v-9h11v9h6.500v-9h13v30q-25 6-50 0z" />
              }
              @case ('q') {
                <path d="M34 77q9-9 7-20h18q-2 11 7 20z" />
                <path d="M19 23l13 34q18 7 36 0l13-34-15 14-16-25-16 25z" />
              }
              @case ('k') {
                <path d="M34 77q9-9 7-19h18q-2 10 7 19z" />
                <path d="M50 32q-22-15-30 4-3 14 13 23 17 6 34 0 16-9 13-23-8-19-30-4z" />
              }
            }
            <path d="M28 84q2-9 9-10h26q7 1 9 10z" />
            <path d="M20 94v-5q1-6 7-6h46q6 0 7 6v5q-30 4-60 0z" />
          </g>
          @switch (kind()) {
            @case ('p') {
              <path class="shine" d="M38 27q3-7 9-9" />
            }
            @case ('n') {
              <path class="shine" d="M33 39l10-13" />
              <circle class="eyes" cx="45" cy="31" r="4.5" />
              <path class="detail" d="M60 24q12 9 13 26M57 35q8 7 8 20" />
              <path class="detail" d="M28 44l3 1" />
            }
            @case ('b') {
              <path class="shine" d="M37 37q2-7 7-12" />
              <path class="detail" d="M59 21l-7 10" />
            }
            @case ('r') {
              <path class="shine" d="M31 22v12" />
              <path class="detail" d="M44 66q6 5 12 0" />
            }
            @case ('q') {
              <path class="shine" d="M29 36l5 13" />
              <g class="gold">
                <circle cx="18" cy="21" r="5.500" />
                <circle cx="50" cy="10" r="6" />
                <circle cx="82" cy="21" r="5.500" />
              </g>
            }
            @case ('k') {
              <path class="shine" d="M28 43q0-7 6-9" />
              <path class="gold" d="M46 30V19h-8v-8h8V3h8v8h8v8h-8v11z" />
            }
          }
          <path class="shine" d="M28 88h10" />
          @if (kind() !== 'n') {
            <g class="eyes" [attr.transform]="'translate(0 ' + eyes() + ')'">
              <circle cx="43" cy="0" r="3.800" />
              <circle cx="57" cy="0" r="3.800" />
            </g>
          }
        </g>
      </g>
      @if (armed()) {
        <g class="weapon">
          @switch (kind()) {
            @case ('p') {
              <path class="blade" d="M71 65L95 27l6-3-1 7-22 39z" />
              <path class="hilt" d="M66 59l14 10M73 65l-7 10" />
            }
            @case ('n') {
              <path class="hilt" d="M72 68q10-2 12-12" />
              <path d="M79 57q9-9 15 4" />
            }
            @case ('b') {
              <path class="hilt" d="M76 92L81 34" />
              <circle class="glow" cx="82" cy="25" r="10" />
            }
            @case ('r') {
              <path class="hilt" d="M70 58h14" />
              <circle fill="#8c95a5" cx="92" cy="58" r="10" />
            }
            @case ('q') {
              <path class="hilt" d="M70 74L87 42" />
              <path class="glow" d="M90 18l4 11 11 1-8 8 2 11-9-6-10 6 3-11-9-8 12-1z" />
            }
            @case ('k') {
              <path class="hilt" d="M70 82L89 24" />
              <path class="blade" d="M84 26q16-18 27 7-13 11-22 8z" />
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

  protected readonly fill = computed(() => `url(#dg-chess-${this.color()})`);
  /** Hoe hoog het gezicht zit: in het hoofd van een pion, in de kroon van een koning. */
  protected readonly eyes = computed(() => EYES[this.kind()]);
}

const EYES: Readonly<Record<PieceKind, number>> = { p: 33, n: 31, b: 43, r: 56, q: 48, k: 47 };
