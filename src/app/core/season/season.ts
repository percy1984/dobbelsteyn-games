import { DOCUMENT } from '@angular/common';
import { DestroyRef, Service, computed, effect, inject, signal } from '@angular/core';
import { Day, Look, THEMES, Theme, changedBetween, dayOf, themeOn } from './calendar';

const KEY = 'dg.season';

/** Wat de speler zelf koos; staat alleen in de browser. */
interface Choice {
  /** Mag het thema vanzelf wisselen als er een nieuwe periode ingaat? */
  readonly auto: boolean;
  /** Een zelf gekozen thema, en op welke dag. */
  readonly pick: { readonly look: Look; readonly on: Day } | null;
  /** Thema's die nooit vanzelf verschijnen. */
  readonly off: readonly Theme[];
}

const START: Choice = { auto: true, pick: null, off: [] };

/**
 * Het thema van nu. Normaal volgt dat de datum. Een zelf gekozen thema blijft staan tot er een nieuwe
 * periode ingaat (na Kerst dus tot oud en nieuw), of voor altijd als vanzelf wisselen uit staat.
 */
@Service()
export class Season {
  private readonly choice = signal<Choice>(read());
  readonly today = signal<Day>(dayOf(new Date()));
  /** Staat de themakiezer open? */
  readonly choosing = signal(false);

  readonly auto = computed(() => this.choice().auto);
  readonly off = computed(() => this.choice().off);
  /** Het thema dat bij de datum hoort, zonder de eigen keuze. */
  readonly scheduled = computed(() => themeOn(this.today(), this.off()));
  /** De eigen keuze, zolang die geldt. */
  readonly picked = computed((): Look | null => {
    const { auto, pick, off } = this.choice();
    return pick && (!auto || !changedBetween(pick.on, this.today(), off)) ? pick.look : null;
  });
  readonly look = computed(() => this.picked() ?? this.scheduled());

  constructor() {
    const document = inject(DOCUMENT);
    effect(() => {
      document.documentElement.dataset['season'] = this.look();
    });

    // Een app op een telefoon blijft soms dagen open: kijk bij terugkomst en elke minuut naar de datum.
    const check = (): void => this.today.set(dayOf(new Date()));
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    });
  }

  /** Kies zelf een thema. */
  pick(look: Look): void {
    this.save({ ...this.choice(), pick: { look, on: this.today() } });
  }

  /** Terug naar het thema van de datum. */
  follow(): void {
    this.save({ ...this.choice(), auto: true, pick: null });
  }

  /** Zet vanzelf wisselen aan of uit. Bij uit blijft staan wat je nu ziet. */
  setAuto(auto: boolean): void {
    if (auto) {
      this.follow();
    } else {
      this.save({ ...this.choice(), auto, pick: { look: this.look(), on: this.today() } });
    }
  }

  /** Mag dit thema vanzelf verschijnen? */
  allow(theme: Theme, allowed: boolean): void {
    const off = this.off().filter((name) => name !== theme);
    this.save({ ...this.choice(), off: allowed ? off : [...off, theme] });
  }

  private save(choice: Choice): void {
    this.choice.set(choice);
    try {
      localStorage.setItem(KEY, JSON.stringify(choice));
    } catch {
      // Zonder opslag (privévenster) geldt de keuze zolang de pagina open blijft.
    }
  }
}

function read(): Choice {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Choice> | null;
    if (!saved || typeof saved !== 'object') {
      return START;
    }
    const known = (look: unknown): look is Look =>
      look === 'geen' || THEMES.includes(look as Theme);
    const pick = saved.pick && known(saved.pick.look) && Number.isInteger(saved.pick.on);
    return {
      // Vastgezet zonder geldig thema kan niet; dan volgen we de datum weer.
      auto: saved.auto !== false || !pick,
      pick: pick ? saved.pick! : null,
      off: Array.isArray(saved.off) ? THEMES.filter((theme) => saved.off!.includes(theme)) : [],
    };
  } catch {
    return START;
  }
}
