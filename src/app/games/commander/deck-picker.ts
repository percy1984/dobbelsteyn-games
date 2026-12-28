import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { CommanderView, DeckInfo, imageUrl } from './commander-view';

const COLORS = ['W', 'U', 'B', 'R', 'G'] as const;

/** Kies een deck: zoek op naam of commander, of filter op kleur. */
@Component({
  imports: [NgOptimizedImage],
  selector: 'dg-commander-deck-picker',
  styleUrl: './deck-picker.scss',
  template: `
    <div class="tools">
      <label class="search">
        <span>{{ i18n.t('game.commander.decks.search') }}</span>
        <input type="search" [value]="search()" (input)="search.set(value($event))" />
      </label>
      <fieldset>
        <legend>{{ i18n.t('game.commander.decks.colors') }}</legend>
        @for (color of colors; track color) {
          <label class="pip" [attr.data-color]="color">
            <input type="checkbox" [checked]="wanted().has(color)" (change)="toggle(color)" />
            <span>{{ i18n.t(colorKey(color)) }}</span>
          </label>
        }
      </fieldset>
      <button
        type="button"
        class="button button--secondary"
        [disabled]="disabled()"
        (click)="chosen.emit(0)"
      >
        {{ i18n.t('game.commander.decks.random') }}
      </button>
    </div>
    <p role="status">{{ i18n.t('game.commander.decks.found', { count: found().length }) }}</p>
    <ul>
      @for (deck of found(); track deck.id) {
        <li>
          <button type="button" class="deck" [disabled]="disabled()" (click)="chosen.emit(deck.id)">
            @if (deck.image; as image) {
              <img [ngSrc]="url(image)" width="146" height="204" alt="" />
            }
            <span class="deck__text">
              <strong>{{ deck.chiefs.join(' + ') }}</strong>
              <span>{{ deck.name }}</span>
              @if (deck.place) {
                <span>{{
                  i18n.t('game.commander.decks.place', {
                    place: deck.place,
                    players: deck.players ?? 0,
                  })
                }}</span>
              }
              <span class="deck__colors">{{ colorNames(deck) }}</span>
            </span>
          </button>
        </li>
      }
    </ul>
    <p class="credit">
      {{ i18n.t('game.commander.decks.credit') }}
      <a href="https://topdeck.gg" target="_blank" rel="noopener">TopDeck.gg</a>.
      {{ i18n.t('game.commander.decks.credit.images') }}
      <a href="https://scryfall.com" target="_blank" rel="noopener">Scryfall</a>.
      {{ i18n.t('game.commander.decks.credit.wizards') }}
    </p>
  `,
})
export class CommanderDeckPicker {
  protected readonly i18n = inject(I18n);

  readonly decks = input.required<readonly DeckInfo[]>();
  readonly pool = input.required<CommanderView['pool']>();
  readonly disabled = input(false);
  /** Nummer van het deck; 0 is een willekeurig deck. */
  readonly chosen = output<number>();

  protected readonly colors = COLORS;
  protected readonly search = signal('');
  protected readonly wanted = signal<ReadonlySet<string>>(new Set());

  protected readonly found = computed(() => {
    const words = this.search().toLowerCase().split(/\s+/).filter(Boolean);
    const colors = [...this.wanted()];
    const pool = this.pool();
    return this.decks().filter((deck) => {
      const text = `${deck.name} ${deck.chiefs.join(' ')}`.toLowerCase();
      return (
        (pool === 'alles' || deck.kind === pool) &&
        words.every((word) => text.includes(word)) &&
        colors.every((color) => deck.colors.includes(color))
      );
    });
  });

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected toggle(color: string): void {
    this.wanted.update((set) => {
      const next = new Set(set);
      if (!next.delete(color)) {
        next.add(color);
      }
      return next;
    });
  }

  protected colorKey(color: string): TranslationKey {
    return `game.commander.color.${color}` as TranslationKey;
  }

  protected colorNames(deck: DeckInfo): string {
    return deck.colors
      ? [...deck.colors].map((color) => this.i18n.t(this.colorKey(color))).join(', ')
      : this.i18n.t('game.commander.color.none');
  }

  protected url(path: string): string {
    return imageUrl(path, 'small');
  }
}
