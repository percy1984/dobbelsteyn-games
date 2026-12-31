import { DOCUMENT } from '@angular/common';
import { Component, inject, input, model, output, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/**
 * Houd ingedrukt om iets geheims te zien; loslaten verbergt het meteen. De ouder toont het geheim zolang
 * `open` waar is. Kiezen gaat met dezelfde vinger: schuif naar een element met `data-target` en laat los.
 *
 * Met een toetsenbord of schermlezer is vasthouden onhandig: dan zet Enter het open en weer dicht.
 */
@Component({
  selector: 'dg-hold-pad',
  host: {
    '(document:pointermove)': 'move($event)',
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
      {{ label() || i18n.t('game.wolvenuur.hold') }}
    </button>
  `,
})
export class HoldPad {
  protected readonly i18n = inject(I18n);
  private readonly doc = inject(DOCUMENT);

  readonly label = input('');
  readonly open = model(false);
  /** De naam onder de vinger, om hem op te laten lichten. */
  readonly hover = output<number | null>();
  readonly picked = output<number>();

  private readonly pointer = signal<number | null>(null);

  protected press(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    this.pointer.set(event.pointerId);
    this.open.set(true);
  }

  protected move(event: PointerEvent): void {
    if (event.pointerId === this.pointer()) {
      this.hover.emit(this.targetAt(event));
    }
  }

  protected release(event: PointerEvent): void {
    if (event.pointerId !== this.pointer()) {
      return;
    }
    const target = this.targetAt(event);
    this.close();
    if (target !== null) {
      this.picked.emit(target);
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
    this.hover.emit(null);
  }

  private targetAt(event: PointerEvent): number | null {
    const target = this.doc
      .elementFromPoint?.(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-target]')?.dataset['target'];
    return target === undefined ? null : Number(target);
  }
}
