import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { parseCard } from './card.models';

/** De naam van een kaart in de taal van de speler, bijvoorbeeld "schoppen vrouw" voor `SQ`. */
export function cardLabel(i18n: I18n, card: string): string {
  if (card === 'XX') {
    return i18n.t('cards.joker');
  }
  const { suit, rank } = parseCard(card);
  return i18n.t('cards.label' as TranslationKey, {
    suit: i18n.text(`cards.suit.${suit}`),
    rank: 'TJQKA'.includes(rank) ? i18n.text(`cards.rank.${rank}`) : rank,
  });
}
