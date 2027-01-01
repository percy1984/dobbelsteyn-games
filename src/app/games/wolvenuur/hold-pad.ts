import { Component, input, model, signal } from '@angular/core';

/**
 * Houd ingedrukt om iets geheims te zien; loslaten verbergt het meteen. De ouder toont het geheim zolang
 * `open` waar is. Alleen om te kijken: zet nooit knoppen in het geheim, want je vinger is bezet.
 *
 * Met een toetsenbord of schermlezer is vasthouden onhandig: dan zet Enter het open en weer dicht.
 */
@Component({
  selector: 'dg-hold-pad',
  host: {
    'data-fx': 'off',
    '(document:pointerup)': 'release($event)',
    '(document:pointercancel)': 'close()',
    '(document:visibilitychange)': 'close()',
    '(window:blur)': 'close()',
  },
  styles: `
    button {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.875rem;
      inline-size: 100%;
      min-block-size: 5.5rem;
      padding: 0.5rem 1rem;
      border: 0;
      border-radius: 1.5rem;
      background: linear-gradient(#2c3c78, #1c2857);
      box-shadow:
        inset 0 2px 0 rgb(255 255 255 / 0.18),
        0 0.375rem 0 #0b1129;
      color: #f0f4ff;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      /* Geen scrollen, vergrootglas of menu bij lang drukken. */
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }

    button[aria-pressed='true'] {
      background: #16204a;
      box-shadow: inset 0 0.25rem 0.75rem rgb(0 0 0 / 0.6);
      transform: translateY(0.25rem);
    }

    svg {
      flex: none;
      inline-size: 3.25rem;
      block-size: 3.25rem;
      fill: none;
      stroke: #ffe0a0;
      stroke-linecap: round;
      stroke-width: 2.5;
    }

    button:focus-visible {
      outline: 3px solid #b3caff;
      outline-offset: 2px;
    }
  `,
  template: `
    <button
      type="button"
      [attr.aria-pressed]="open()"
      (pointerdown)="press($event)"
      (click)="toggle($event)"
      (contextmenu)="$event.preventDefault()"
    >
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path
          d="M10 30q-4-22 14-22t14 20q0 6-2 11M16 38q-3-8-2-14 1-10 10-10t10 11q0 9-3 16M22 42q-3-9-2-16 0-5 4-5t4 5q1 9-2 17M24 27q1 6 0 12"
        />
      </svg>
      {{ label() }}
    </button>
  `,
})
export class HoldPad {
  readonly label = input.required<string>();
  readonly open = model(false);
  private readonly pointer = signal<number | null>(null);

  protected press(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    this.pointer.set(event.pointerId);
    this.open.set(true);
  }

  protected release(event: PointerEvent): void {
    if (event.pointerId === this.pointer()) {
      this.close();
    }
  }

  /** Alleen het toetsenbord en schermlezers: een klik van een vinger of muis heeft een `detail`. */
  protected toggle(event: MouseEvent): void {
    if (event.detail === 0) {
      this.open.update((open) => !open);
    }
  }

  protected close(): void {
    this.pointer.set(null);
    this.open.set(false);
  }
}
