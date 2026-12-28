import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { TableView, infoOf } from './commander-view';

/** Forge spreekt Engels; de teksten die je steeds tegenkomt staan hier in het Nederlands. */
const BUTTONS: Readonly<Record<string, string>> = {
  OK: 'Klaar',
  Cancel: 'Annuleer',
  Yes: 'Ja',
  No: 'Nee',
  Keep: 'Houden',
  Mulligan: 'Nieuwe hand',
  Auto: 'Betaal automatisch',
  Undo: 'Ongedaan maken',
  'End Turn': 'Beurt overslaan',
  'Alpha Strike': 'Val aan met alles',
  'Call Back': 'Roep terug',
  Play: 'Beginnen',
  Draw: 'Trekken',
};

const PHASES: Readonly<Record<string, readonly [nl: string, en: string]>> = {
  UNTAP: ['Rechtzetten', 'Untap'],
  UPKEEP: ['Onderhoud', 'Upkeep'],
  DRAW: ['Trekken', 'Draw'],
  MAIN1: ['Eerste hoofdfase', 'First main phase'],
  COMBAT_BEGIN: ['Begin van het gevecht', 'Beginning of combat'],
  COMBAT_DECLARE_ATTACKERS: ['Aanvallen', 'Declare attackers'],
  COMBAT_DECLARE_BLOCKERS: ['Blokkeren', 'Declare blockers'],
  COMBAT_FIRST_STRIKE_DAMAGE: ['Eerste schade', 'First strike damage'],
  COMBAT_DAMAGE: ['Schade', 'Combat damage'],
  COMBAT_END: ['Einde van het gevecht', 'End of combat'],
  MAIN2: ['Tweede hoofdfase', 'Second main phase'],
  END_OF_TURN: ['Eindstap', 'End step'],
  CLEANUP: ['Opruimen', 'Cleanup'],
};

export function phaseText(i18n: I18n, phase: string): string {
  return PHASES[phase]?.[i18n.lang() === 'nl' ? 0 : 1] ?? '';
}

/** Geeft de speler kans om te handelen, zonder dat er iets specifieks gevraagd wordt. */
export function isPriority(table: TableView): boolean {
  return table.input.text.startsWith('Priority:');
}

export function buttonText(i18n: I18n, table: TableView, which: 'ok' | 'cancel'): string {
  const label = table.input[which] ?? '';
  const t = (key: string): string => i18n.t(`game.commander.button.${key}` as TranslationKey);
  if (which === 'ok' && isPriority(table)) {
    if (table.stack.length > 0) {
      return t('resolve');
    }
    if (table.active !== table.me) {
      return t('pass');
    }
    return table.phase === 'MAIN1'
      ? t('combat')
      : table.phase === 'MAIN2'
        ? t('done')
        : t('continue');
  }
  return i18n.lang() === 'nl' ? (BUTTONS[label] ?? label) : label;
}

/** De titel van een vraagvenster of een losse zin van Forge. */
export function askText(i18n: I18n, text: string): string {
  if (i18n.lang() !== 'nl') {
    return text === 'damage' ? 'Divide the damage' : text;
  }
  const found = SENTENCES.find(([pattern]) => pattern.test(text));
  return found ? text.replace(found[0], found[1]) : text;
}

const SENTENCES: readonly (readonly [RegExp, string])[] = [
  [/^damage$/, 'Verdeel de schade'],
  [/^Choose X for (.+)$/s, 'Kies X voor $1'],
  [/^Looking at cards in (.+?)(?:'s?)? library$/s, 'Kaarten uit de stapel van $1'],
  [/^Looking at cards in (.+?)(?:'s?)? hand$/s, 'Kaarten uit de hand van $1'],
  [/^Select target spell$/, 'Kies een spreuk op de stapel als doel'],
  [/^Select target Card\.\S+$/, 'Kies een doel'],
  [/^Select target (.+)$/s, 'Kies als doel: $1'],
  [/^Choose optional costs$/, 'Wil je extra betalen?'],
  [/^Choose cards to activate from opening hand.*$/s, 'Kaarten die je nu al mag gebruiken'],
  [/^Do you want to pay (\d+) life\?$/, 'Wil je $1 leven betalen?'],
  [/^Sacrifice (.+)\?$/s, 'Wil je $1 opofferen?'],
  [/^Use triggered ability of (.+?)\?.*$/s, 'Wil je het effect van $1 gebruiken?'],
  [/^(.+?)\s+Select a card from your library$/s, '$1: kies een kaart uit je deck'],
  [/^Select a card from your library$/, 'Kies een kaart uit je deck'],
  [
    /^Cancel Search\? Up to (\d+) more card\(s\) can be selected\.$/,
    'Stoppen met zoeken? Je mag nog $1 kaart(en) kiezen.',
  ],
  [/^Waiting for (.+?)\.\.\.$/s, 'Wachten op $1'],
  [
    /^Return (\d+) card\(s\) to the bottom of your library$/,
    'Leg $1 kaart(en) uit je hand onder op je stapel',
  ],
];

/** Wat er nu van je gevraagd wordt, zo kort mogelijk. */
export function promptText(i18n: I18n, table: TableView): string {
  const { kind, text } = table.input;
  const t = (key: string, params: Record<string, string> = {}): string =>
    i18n.t(`game.commander.prompt.${key}` as TranslationKey, params);
  const nameOf = (seat: number | undefined): string =>
    table.players.find((player) => player.seat === seat)?.name ?? '';

  if (!table.input.mine) {
    // De laatste zin van Forge kan nog over je vorige actie gaan.
    const busy = table.players.find((player) => player.priority && player.seat !== table.me);
    return t('wait', { name: busy?.name ?? nameOf(table.active) });
  }
  if (isPriority(table)) {
    const [top] = table.stack;
    if (top) {
      const what = infoOf(top.card, table.defs)?.name ?? top.text;
      return top.seat === table.me
        ? t('stack.own', { card: what })
        : t('stack.other', { name: nameOf(top.seat), card: what });
    }
    return table.active === table.me ? t('own') : t('other', { name: nameOf(table.active) });
  }
  const pay = /^(.*?)\s*Pay Mana Cost: (.+)$/s.exec(text);
  if (pay) {
    const what = pay[1].replace(/ \(\d+\)| - .*$/gs, '').trim();
    return t(table.input.ok ? 'pay' : 'pay.manual', { card: what, cost: manaText(pay[2]) });
  }
  if (kind === 'InputAttack') {
    const target = /attack (.+?) or select/s.exec(text)?.[1] ?? '';
    return table.players.filter((player) => player.sel).length > 0
      ? t('attack.many', { name: target })
      : t('attack', { name: target });
  }
  if (kind === 'InputBlock') {
    return t('block');
  }
  if (/Do you want to keep your hand\?/.test(text)) {
    return t('mulligan');
  }
  if (/won the coin toss/.test(text)) {
    return t('toss');
  }
  const discard = /Select (\d+) card\(s\) to discard/.exec(text);
  if (discard) {
    return t('discard', { count: discard[1] });
  }
  return askText(i18n, text);
}

/** `{2}{B}` wordt `2 B`. */
export function manaText(cost: string): string {
  return cost.replace(/\{([^}]+)\}/g, '$1 ').trim();
}
