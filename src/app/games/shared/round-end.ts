import { DestroyRef, inject, signal } from '@angular/core';

/** Zo lang zie je na een ronde eerst de tafel met de kaarten, voordat de punten komen. */
export const HANDS_MS = 3000;

/**
 * Het einde van een ronde: eerst de tafel met ieders kaarten, daarna de punten. De speler wisselt daartussen
 * zo vaak hij wil en gaat vanuit beide verder. Aanmaken in een veld of de constructor van een component.
 */
export class RoundEnd<T> {
  private readonly shown = signal<T | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private finish: (() => void) | null = null;

  /** De ronde die net klaar is, zolang de speler nog niet verder is. */
  readonly round = this.shown.asReadonly();
  /** Liggen de kaarten in beeld, of de punten? */
  readonly cards = signal(false);
  /** Kan de speler verder naar een volgende ronde? */
  readonly next = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /**
   * Toont het einde van deze ronde. Met `next` is dat klaar als de speler verdergaat; na de laatste ronde
   * als de punten in beeld komen, want daarna staat de eindstand er.
   */
  async show(round: T, next: boolean): Promise<void> {
    this.next.set(next);
    this.cards.set(true);
    this.shown.set(round);
    await new Promise<void>((resolve) => {
      this.finish = resolve;
      this.timer = setTimeout(() => this.showCards(false), HANDS_MS);
    });
    this.finish = null;
    this.next.set(false);
    this.cards.set(false);
    this.shown.set(null);
  }

  toggle(): void {
    this.showCards(!this.cards());
  }

  proceed(): void {
    clearTimeout(this.timer);
    this.finish?.();
  }

  private showCards(cards: boolean): void {
    clearTimeout(this.timer);
    this.cards.set(cards);
    if (!cards && !this.next()) {
      this.finish?.();
    }
  }
}
