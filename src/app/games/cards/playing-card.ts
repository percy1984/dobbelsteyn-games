import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { SeasonShapes, SeasonWardrobe } from '../../shared/season/season-art';
import { cardLabel } from './card-label';
import { CardPreferences } from './card-preferences';
import { parseCard, rankLabel } from './card.models';

/** De hoogte van een hoofdletter in een lettertype is ongeveer 72% van de lettergrootte. */
const CAP_HEIGHT = 0.72;
/** De letters zijn smal getekend, zoals de indexen in de kaartsets. */
const CONDENSE = 0.55;
const NARROW = "'Arial Narrow', 'Roboto Condensed', Arial, Helvetica, sans-serif";
const WIDE = 'Arial, Helvetica, sans-serif';
/** Grote letters krijgen op elk toestel dezelfde breedte; deze zijn van zichzelf smaller. */
const SLIM: Readonly<Record<string, number>> = { '1': 0.6, J: 0.8 };

/**
 * Eén speelkaart. Zonder `card` ligt hij met de achterkant boven. De voorkant is de SVG uit de
 * gekozen kaartset, met de rangletter in de hoek er als aparte laag overheen, zodat de speler zijn
 * letterset kan kiezen (J Q K A, B V H A, V D R 1 of B D K A). Set, achterkant en letters komen uit
 * de voorkeuren van de speler (`CardPreferences`).
 */
@Component({
  imports: [NgOptimizedImage, SeasonShapes],
  selector: 'dg-card',
  styleUrl: './playing-card.scss',
  template: `
    @if (card() === 'XX') {
      <svg
        class="pcard__joker"
        viewBox="0 0 250 350"
        role="img"
        [attr.aria-label]="i18n.t('cards.joker')"
      >
        <rect
          x="1"
          y="1"
          width="248"
          height="348"
          rx="14"
          fill="#fff"
          stroke="#8a8a8a"
          stroke-width="2"
        />
        <path
          d="M125 85l26 54 59 8-43 41 11 59-53-29-53 29 11-59-43-41 59-8z"
          fill="#b3261e"
          [attr.transform]="large() ? 'translate(-31 -44) scale(1.25)' : null"
        />
        <g
          font-family="Arial, Helvetica, sans-serif"
          font-weight="700"
          [attr.font-size]="large() ? 72 : 54"
          fill="#1c1c1c"
          text-anchor="middle"
        >
          @for (flip of [null, 'rotate(180 125 175)']; track $index) {
            <text
              x="125"
              y="62"
              [attr.textLength]="large() ? 234 : null"
              lengthAdjust="spacingAndGlyphs"
              [attr.transform]="flip"
            >
              JOKER
            </text>
          }
        </g>
      </svg>
    } @else if (face(); as f) {
      <img [ngSrc]="f.url" width="250" height="350" [alt]="f.label" />
      <svg
        class="pcard__index"
        [attr.viewBox]="f.viewBox"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <!-- Links boven, en dezelfde letter 180 graden gedraaid rechts onder. -->
        @for (flip of [null, f.flip]; track $index) {
          <g [attr.transform]="flip">
            <text
              [attr.transform]="f.transform"
              text-anchor="middle"
              [attr.font-family]="f.font"
              [attr.textLength]="f.textLength"
              lengthAdjust="spacingAndGlyphs"
              font-weight="700"
              [attr.font-size]="f.fontSize"
              [attr.fill]="f.color"
            >
              {{ f.text }}
            </text>
          </g>
        }
      </svg>
    } @else if (backUrl(); as url) {
      <img [ngSrc]="url" width="250" height="350" [alt]="i18n.t('cards.faceDown')" />
      @if (wardrobe.look(); as look) {
        <!-- Een medaillon van het thema op de achterkant die de speler koos. -->
        <svg class="pcard__season" viewBox="0 0 250 350" aria-hidden="true" focusable="false">
          <circle cx="125" cy="175" r="72" />
          <g [dgSeasonArt]="look.props[1]" transform="translate(72 122) scale(3.3)" />
        </svg>
      }
    }
  `,
})
export class PlayingCard {
  protected readonly i18n = inject(I18n);
  protected readonly wardrobe = inject(SeasonWardrobe);
  private readonly prefs = inject(CardPreferences);

  /** De kaart, bijvoorbeeld `HT` (harten tien) of `XX` (joker). Leeg of null: de achterkant. */
  readonly card = input<string | null>(null);

  constructor() {
    void this.prefs.load();
  }

  protected readonly large = computed(() => this.prefs.set()?.index.width !== undefined);
  protected readonly backUrl = computed(() => this.prefs.backUrl());

  /** Alles om de voorkant te tekenen, of null als de achterkant boven ligt (of de set nog laadt). */
  protected readonly face = computed(() => {
    const card = this.card();
    const set = this.prefs.set();
    if (!card || card === 'XX' || !set) {
      return null;
    }

    const { suit, rank } = parseCard(card);
    const url = this.prefs.cardUrl(card);
    const color = this.prefs.suitColour(suit);
    if (!url || !color) {
      return null;
    }
    const [width, height] = set.index.viewBox;
    const capHeight = set.index.height * height;
    const x = set.index.centerX * width;
    const baseline = (set.index.top + set.index.height) * height;

    const text = rankLabel(rank, this.prefs.letters());
    const wide = set.index.width;

    return {
      url,
      label: cardLabel(this.i18n, card),
      text,
      font: wide ? WIDE : NARROW,
      textLength: wide ? wide * width * (SLIM[text] ?? 1) : null,
      color,
      viewBox: `0 0 ${width} ${height}`,
      fontSize: capHeight / CAP_HEIGHT,
      transform: `translate(${x} ${baseline}) scale(${wide ? 1 : CONDENSE} 1)`,
      flip: `rotate(180 ${width / 2} ${height / 2})`,
    };
  });
}
