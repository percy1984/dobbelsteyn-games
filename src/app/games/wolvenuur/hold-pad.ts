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
    '(document:pointerup)': 'release($event)',
    '(document:pointercancel)': 'close()',
    '(document:visibilitychange)': 'close()',
    '(window:blur)': 'close()',
  },
  styles: `
    button {
      inline-size: 100%;
      min-block-size: 5.5rem;
      border: 2px solid #56648f;
      border-radius: 1.25rem;
      background: #141b31;
      color: #dfe6fb;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      /* Geen scrollen, vergrootglas of menu bij lang drukken. */
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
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
