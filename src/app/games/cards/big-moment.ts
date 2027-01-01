import { Component, computed, input } from '@angular/core';
import { SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';

/** De sfeer van een groot moment: slecht nieuws, een feestje of gewoon nieuws. */
export type MomentTone = 'bad' | 'gold' | 'plain';

/** Een groot moment dat even over de tafel staat. */
export interface Moment {
  readonly tone: MomentTone;
  readonly title: string;
  readonly sub?: string;
  /** Om wie het gaat; zijn gezicht staat erboven. */
  readonly seat?: number;
}

/**
 * Een groot woord over de tafel, met stralen en het gezicht van de speler: een rij pakken, een pit, eruit
 * liggen. Zet hem in een element met `position: relative` en haal hem weg als het moment voorbij is.
 * Alleen beeld: de gewone melding van het spel vertelt hetzelfde aan schermlezers.
 */
@Component({
  selector: 'dg-big-moment',
  imports: [Avatar],
  host: { 'aria-hidden': 'true', '[attr.data-tone]': 'moment().tone' },
  styles: `
    :host {
      --glow: #ffd34d;
      --ink: #ffffff;
      position: absolute;
      inset: 0;
      z-index: 30;
      display: grid;
      place-items: center;
      overflow: hidden;
      border-radius: inherit;
      pointer-events: none;
    }
    :host([data-tone='bad']) {
      --glow: #ff3b30;
    }
    :host([data-tone='plain']) {
      --glow: #9fd0ff;
    }
    .shade,
    .rays {
      position: absolute;
    }
    .shade {
      inset: 0;
      background: radial-gradient(closest-side, rgb(0 0 0 / 0.66) 30%, rgb(0 0 0 / 0.22));
    }
    .rays {
      inset: 50% auto auto 50%;
      inline-size: 44rem;
      margin: -22rem 0 0 -22rem;
      aspect-ratio: 1;
      background: repeating-conic-gradient(var(--glow) 0 9deg, transparent 9deg 24deg);
      mask: radial-gradient(closest-side, #000 12%, transparent 62%);
      opacity: 0.5;
    }
    .plate {
      --avatar-size: clamp(3rem, 12dvh, 4.75rem);
      position: relative;
      display: grid;
      justify-items: center;
      gap: 0.25rem;
      max-inline-size: 94%;
      text-align: center;
    }
    dg-avatar {
      filter: drop-shadow(0 0.375rem 0.5rem rgb(0 0 0 / 0.5));
    }
    p {
      margin: 0;
    }
    .title {
      color: var(--ink);
      font-family: var(--dg-display);
      font-size: clamp(2.25rem, min(15vw, 13dvh), 5rem);
      line-height: 1;
      overflow-wrap: anywhere;
      text-shadow:
        0 0 0.25rem rgb(0 0 0 / 0.9),
        0 0.25rem 0 color-mix(in oklab, var(--glow), black 45%),
        0 0 1.75rem var(--glow);
    }
    .sub {
      padding: 0.25rem 0.875rem;
      border-radius: 99rem;
      background: rgb(0 0 0 / 0.72);
      color: #fff;
      font-size: 1.0625rem;
      font-weight: 800;
      line-height: 1.25;
      text-wrap: balance;
    }
    @media (prefers-reduced-motion: no-preference) {
      .shade {
        animation: fade 160ms ease-out backwards;
      }
      .rays {
        animation:
          fade 200ms ease-out backwards,
          spin 14s linear infinite;
      }
      .plate {
        animation: slam 520ms var(--dg-spring) backwards;
      }
      dg-avatar {
        animation: hop 700ms 120ms var(--dg-spring) backwards;
      }
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
    @keyframes spin {
      to {
        rotate: 1turn;
      }
    }
    @keyframes slam {
      from {
        opacity: 0;
        transform: scale(2.4) rotate(-8deg);
      }
    }
    @keyframes hop {
      from {
        transform: translateY(1.5rem) scale(0.3) rotate(25deg);
      }
    }
  `,
  template: `
    <div class="shade"></div>
    <div class="rays"></div>
    <div class="plate">
      @if (player(); as player) {
        <dg-avatar [name]="player.name" [bot]="player.kind === 'bot'" [seat]="player.seatNo" />
      }
      <p class="title">{{ moment().title }}</p>
      @if (moment().sub) {
        <p class="sub">{{ moment().sub }}</p>
      }
    </div>
  `,
})
export class BigMoment {
  readonly moment = input.required<Moment>();
  readonly seats = input<readonly SeatView[]>([]);

  protected readonly player = computed(() =>
    this.seats().find((seat) => seat.seatNo === this.moment().seat),
  );
}
