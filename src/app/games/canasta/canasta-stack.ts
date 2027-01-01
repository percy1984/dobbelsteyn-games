import { Component, input } from '@angular/core';
import { PlayingCard } from '../cards/playing-card';

/** De stok of de aflegstapel. `note` is een bijzondere stand, zoals "gedraaid" of "dicht". */
@Component({
  selector: 'dg-canasta-stack',
  imports: [PlayingCard],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.25rem;
    }

    .stack__card {
      position: relative;
      display: grid;
      flex: none;
      width: clamp(2rem, min(11vw, 8vh), 6rem);
      aspect-ratio: 5 / 7;
      border-radius: 0.375rem;
      background: rgb(0 0 0 / 0.25);
      box-shadow:
        2px 3px 0 rgb(255 255 255 / 0.35),
        0 0.375rem 0.75rem rgb(0 0 0 / 0.45);
    }

    .stack__card > * {
      grid-area: 1 / 1;
    }

    /* Hier gebeurt nu iets. */
    .stack__card--active {
      outline: 4px solid var(--dg-accent);
      outline-offset: 3px;
    }

    /* Een drie ligt dwars: alles eronder zit vast. */
    .stack__barrier {
      transform: rotate(90deg);
    }

    .stack__barrier + .stack__top {
      transform: translateY(0.375rem) scale(0.85);
    }

    .stack__card--closed .stack__top {
      opacity: 0.45;
    }

    .stack__sign {
      z-index: 1;
      place-self: center;
      width: 62%;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 0 0 2px #1b2440;
    }

    .stack__text {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.125rem;
      max-inline-size: clamp(3.25rem, 14vw, 7rem);
      font-size: clamp(0.75rem, 1.8vh, 1rem);
      line-height: 1.25;
      text-align: center;
    }

    .stack__note {
      padding-inline: 0.375rem;
      border-radius: 0.25rem;
      background: #ffcf5a;
      color: #1b1b1b;
      font-weight: 700;
    }

    @media (max-width: 47.99rem) {
      .stack__note {
        padding-inline: 0.125rem;
        font-size: 0.6875rem;
      }
    }

    @media (max-aspect-ratio: 1 / 1) and (min-height: 52rem) and (min-width: 40rem) {
      :host {
        flex-direction: row;
        gap: 0.75rem;
      }
    }
  `,
  template: `
    <div
      class="stack__card"
      [class.stack__card--active]="active()"
      [class.stack__card--closed]="kind() === 'pile' && note()"
      [attr.data-spot]="kind()"
    >
      @if (barrier(); as barrier) {
        <dg-card class="stack__barrier" [card]="barrier" />
      }
      @if (kind() === 'stock' && filled()) {
        <dg-card />
      }
      @if (top(); as top) {
        <dg-card class="stack__top" [card]="top" />
      }
      @if (note()) {
        <svg class="stack__sign" viewBox="0 0 24 24" aria-hidden="true">
          @if (kind() === 'stock') {
            <path
              d="M18 12a6 6 0 1 1-2-4.5M16.5 4v4h-4"
              fill="none"
              stroke="#1b2440"
              stroke-width="2.25"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          } @else {
            <path
              d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11"
              fill="none"
              stroke="#b3261e"
              stroke-width="2"
            />
            <rect x="6.5" y="11" width="11" height="7.5" rx="1.25" fill="#b3261e" />
          }
        </svg>
      }
    </div>
    <span class="stack__text">
      <span class="stack__count">{{ label() }}</span>
      @if (note()) {
        <strong class="stack__note">{{ note() }}</strong>
      }
    </span>
  `,
})
export class CanastaStack {
  readonly kind = input.required<'stock' | 'pile'>();
  readonly label = input.required<string>();
  readonly note = input('');
  /** Ligt er nog iets op de stok? */
  readonly filled = input(false);
  readonly top = input<string | null>(null);
  readonly barrier = input<string | null>(null);
  readonly active = input(false);
}
