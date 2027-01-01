import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { CardBacks } from './card-backs';
import { CARD_MOVEMENTS, CardPreferences } from './card-preferences';
import { CardSets } from './card-sets';
import { CARD_COLOURS, CardSetManifest, LETTER_SET_IDS, LetterSetId } from './card.models';
import { PlayingCard } from './playing-card';

/**
 * Wat een speler voor zichzelf kiest voor de kaarten: ontwerp van de voorkant, vier of twee
 * kleuren, achterkant en letters op de plaatjes en de aas, met een voorbeeld. Staat in de lobby (zie `GAME_PREFERENCES`) en kan ook
 * in het spel zelf worden getoond. De keuze blijft bewaard in de browser.
 */
@Component({
  imports: [PlayingCard],
  selector: 'dg-card-preferences',
  styleUrl: './card-preferences-panel.scss',
  template: `
    <section class="prefs" aria-labelledby="card-prefs-title">
      <h2 id="card-prefs-title">{{ i18n.t('cards.prefs.title') }}</h2>
      <p class="hint">{{ i18n.t('cards.prefs.hint') }}</p>

      @if (!backOnly()) {
        <div class="field">
          <label for="card-set">{{ i18n.t('cards.prefs.set') }}</label>
          <select
            id="card-set"
            class="select"
            (change)="prefs.setId.set($any($event.target).value)"
          >
            @for (set of sets.sets(); track set.id) {
              <option [value]="set.id" [selected]="set.id === prefs.set()?.id">
                {{ setName(set) }}
              </option>
            }
          </select>
        </div>

        <div class="field">
          <label for="card-colours">{{ i18n.t('cards.prefs.colours') }}</label>
          <select
            id="card-colours"
            class="select"
            (change)="prefs.setColours($any($event.target).value)"
          >
            @for (choice of colourChoices; track choice) {
              <option [value]="choice" [selected]="choice === prefs.colours()">
                {{ i18n.text('cards.colours.' + choice) }}
              </option>
            }
          </select>
        </div>
      }

      <div class="field">
        <label for="card-back">{{ i18n.t('cards.prefs.back') }}</label>
        <select
          id="card-back"
          class="select"
          (change)="prefs.backId.set($any($event.target).value)"
        >
          @for (theme of backs.themes(); track theme.id) {
            <option [value]="theme.id" [selected]="theme.id === prefs.back()?.id">
              {{ theme.name[i18n.lang()] }}
            </option>
          }
        </select>
      </div>

      @if (!backOnly()) {
        <div class="field">
          <label for="card-letters">{{ i18n.t('cards.prefs.letters') }}</label>
          <select
            id="card-letters"
            class="select"
            (change)="prefs.letters.set($any($event.target).value)"
          >
            @for (letters of letterSets; track letters) {
              <option [value]="letters" [selected]="letters === prefs.letters()">
                {{ letterName(letters) }}
              </option>
            }
          </select>
        </div>
      }

      <div class="field">
        <label for="card-movement">{{ i18n.t('cards.prefs.movement') }}</label>
        <select
          id="card-movement"
          class="select"
          (change)="prefs.movement.set($any($event.target).value)"
        >
          @for (choice of movements; track choice) {
            <option [value]="choice" [selected]="choice === prefs.movement()">
              {{ i18n.text('cards.movement.' + choice) }}
            </option>
          }
        </select>
      </div>

      <div class="preview" role="group" [attr.aria-label]="i18n.t('cards.prefs.preview')">
        @for (card of previewCards(); track $index) {
          <dg-card class="preview__card" [card]="card" />
        }
      </div>
    </section>
  `,
})
export class CardPreferencesPanel {
  /** Alleen de achterkant, voor spellen met eigen kaarten. */
  readonly backOnly = input(false);

  protected readonly i18n = inject(I18n);
  protected readonly prefs = inject(CardPreferences);
  protected readonly sets = inject(CardSets);
  protected readonly backs = inject(CardBacks);

  protected readonly letterSets = LETTER_SET_IDS;
  protected readonly movements = CARD_MOVEMENTS;
  protected readonly colourChoices = CARD_COLOURS;
  /** De achterkant en van elke kleur een kaart met een letter, zodat de keuze meteen zichtbaar is. */
  protected readonly previewCards = computed<readonly (string | null)[]>(() =>
    this.backOnly() ? [null] : [null, 'HA', 'SK', 'DJ', 'CQ'],
  );

  constructor() {
    void this.prefs.load();
  }

  protected setName({ name }: CardSetManifest): string {
    return typeof name === 'string' ? name : name[this.i18n.lang()];
  }

  protected letterName(letters: LetterSetId): string {
    return this.i18n.t(`cards.letters.${letters}` as TranslationKey);
  }
}
