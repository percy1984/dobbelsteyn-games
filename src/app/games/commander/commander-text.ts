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
  Top: 'Bovenop',
  Bottom: 'Onderop',
  Library: 'Stapel',
  Graveyard: 'Kerkhof',
  Tap: 'Tappen',
  Untap: 'Rechtzetten',
  ALL: 'Alles',
  White: 'Wit',
  Blue: 'Blauw',
  Black: 'Zwart',
  Red: 'Rood',
  Green: 'Groen',
  Colorless: 'Kleurloos',
};

/** Vragen die van onze eigen brug komen en in geen enkele taal zo op het scherm horen. */
const OWN: Readonly<Record<string, readonly [nl: string, en: string]>> = {
  damage: ['Verdeel de schade', 'Divide the damage'],
  counters: ['Verdeel de fiches', 'Divide the counters'],
  scry: ['Wat hou je bovenop je stapel?', 'What do you keep on top of your library?'],
  'scry-bottom': [
    'In welke volgorde gaan deze kaarten onderop?',
    'In what order do these cards go to the bottom?',
  ],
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
  const nl = i18n.lang() === 'nl';
  const own = OWN[text]?.[nl ? 0 : 1];
  if (own || !nl) {
    return own ?? text;
  }
  const found = SENTENCES.find(([pattern]) => pattern.test(text));
  return found ? text.replace(found[0], found[1]) : (BUTTONS[text] ?? text);
}

/** Forge zet soms de hele kaarttekst boven een vraag. Hiervan blijven de kaartnaam en de vraag over. */
function shortText(i18n: I18n, text: string): string {
  const all = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line);
  const end = all.findIndex((line) => /^(Parent )?Targeted:/.test(line));
  const lines = end > 0 ? all.slice(0, end) : all;
  const question = [...lines]
    .reverse()
    .find((line) => /^(Select|Choose|Target|Exile|Return|Discard|You may) /.test(line));
  if (!question || lines.length < 2) {
    return askText(i18n, text);
  }
  const card = lines[0].split(' - ')[0];
  const more = /\((\d+) more can be targeted\)/.exec(text)?.[1];
  const rest = more ? ` (${i18n.lang() === 'nl' ? 'nog' : 'left'}: ${more})` : '';
  const asked = askText(i18n, question) + rest;
  return card === question || card.length > 60
    ? asked
    : `${card}: ${asked[0].toLowerCase()}${asked.slice(1)}`;
}

const SENTENCES: readonly (readonly [RegExp, string])[] = [
  [/^Choose X for (.+)$/s, 'Kies X voor $1'],
  [/^Looking at cards in (.+?)(?:'s?)? library$/s, 'Kaarten uit de stapel van $1'],
  [/^Looking at cards in (.+?)(?:'s?)? hand$/s, 'Kaarten uit de hand van $1'],
  [/^Select target spell$/, 'Kies een spreuk op de stapel als doel'],
  [/^Select target Card\.\S+$/, 'Kies een doel'],
  [/^Select target creature you control$/, 'kies een van je eigen wezens'],
  [/^Select target creature$/, 'kies een wezen'],
  [/^(?:Select|Choose) another target creature$/, 'kies nog een ander wezen'],
  [/^(?:Select|Choose) any target$/, 'kies een wezen, speler of planeswalker'],
  [/^(?:Select|Choose) (?:up to \w+ )?target opponent$/, 'kies een tegenstander'],
  [/^(?:Select|Choose) target player$/, 'kies een speler'],
  [/^(?:Select|Choose)? ?target (.+)$/is, 'Kies als doel: $1'],
  [/^Choose an opponent$/, 'kies een tegenstander'],
  [/^Choose a player$/, 'kies een speler'],
  [/^Choose a card$/, 'kies een kaart'],
  [/^Choose a color$/, 'Kies een kleur'],
  [/^Choose a card name$/, 'Kies een kaartnaam'],
  [
    /^Attack declaration invalid$/,
    'Zo mag je niet aanvallen. Misschien vallen er te veel wezens aan, moet een wezen verplicht aanvallen, of mag een wezen deze speler niet aanvallen.',
  ],
  [
    /^(.+) must block an attacker, but has not been assigned to block any\.$/s,
    '$1 moet een aanvaller blokkeren. Wijs er een aan.',
  ],
  [
    /^(.+) cannot be blocked with (\d+) creatures you've assigned$/s,
    '$1 mag je niet met $2 wezen(s) blokkeren. Zet er een bij, of haal er een weg: tik eerst de aanvaller aan en dan je eigen wezen.',
  ],
  [
    /^Something went wrong with (.+)\. The game goes on\.$/s,
    'Er ging iets mis met $1. Het potje gaat door.',
  ],
  [/^Something went wrong\. The game goes on\.$/, 'Er ging iets mis. Het potje gaat door.'],
  [
    /^(.+) - Cannot target this card \(Shroud\? Protection\? Restrictions\)\.?$/s,
    '$1: deze kaart kan niet, hij is beschermd of voldoet niet aan de voorwaarde. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(should not share a creature type\)\.?$/s,
    '$1: deze kaart kan niet, de wezens mogen geen type gemeen hebben. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(should share a creature type\)\.?$/s,
    '$1: deze kaart kan niet, de wezens moeten een type gemeen hebben. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(should share a Card type\)\.?$/s,
    '$1: deze kaart kan niet, de kaarten moeten een kaartsoort gemeen hebben. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(mana value limit exceeded\)\.?$/s,
    '$1: deze kaart kan niet, samen kosten de kaarten dan te veel mana. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(power limit exceeded\)\.?$/s,
    '$1: deze kaart kan niet, samen hebben de wezens dan te veel kracht. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(must have same controller\)\.?$/s,
    '$1: deze kaart kan niet, de kaarten moeten van dezelfde speler zijn. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(must have different controllers\)\.?$/s,
    '$1: deze kaart kan niet, kies van elke speler hooguit één kaart. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(must have equal toughness\)\.?$/s,
    '$1: deze kaart kan niet, de wezens moeten evenveel weerstand hebben. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(must have different mana values\)\.?$/s,
    '$1: deze kaart kan niet, de kaarten moeten verschillend veel mana kosten. Kies een andere.',
  ],
  [
    /^(.+) - Cannot target this card \(must have different names\)\.?$/s,
    '$1: deze kaart kan niet, de kaarten moeten verschillende namen hebben. Kies een andere.',
  ],
  [/^(.+) - The selected card is not .+\.$/s, '$1: deze kaart kan niet. Kies een andere.'],
  [/^(.+) - Cannot target this player - already lost\.$/s, '$1: deze speler ligt al uit het spel.'],
  [
    /^(.+) - Cannot (?:target|enchant) this player \(.+\)\.$/s,
    '$1: deze speler kun je niet kiezen, die is beschermd of voldoet niet aan de voorwaarde.',
  ],
  [
    /^(.+) can't be played right now: .+$/s,
    'Je kunt $1 nu niet spelen: er is geen geldig doel, of je voldoet niet aan een voorwaarde of gekozen kosten.',
  ],
  [/^There is nothing to undo right now\.$/, 'Er valt nu niets ongedaan te maken.'],
  [/^No card is called (.+)\.$/s, 'Er is geen kaart met de naam $1.'],
  [/^(.+): (.+) rolled (\d+)$/, '$1: $2 gooide $3'],
  [/^(.+): (.+) picked (.+)$/, '$1: $2 koos $3'],
  [/^Choose a creature type$/, 'Kies een soort wezen'],
  [/^Choose a card type$/, 'Kies een kaartsoort'],
  [/^Choose a library position$/, 'Waar in je stapel?'],
  [/^Choose which defender to attack with (.+)$/s, 'Wie valt $1 aan?'],
  [/^Choose Amount for Multikicker: (.+)$/s, 'Hoe vaak wil je $1 extra betalen?'],
  [/^Choose card\(s\) to put into hand$/, 'kies wat je in je hand neemt'],
  [/^Choose card\(s\) to put into battlefield$/, 'kies wat er in het spel komt'],
  [/^Choose card\(s\) to put into exile$/, 'kies wat je verbant'],
  [
    /^You may choose a creature card to put on the battlefield$/,
    'je mag een wezen kiezen dat in het spel komt',
  ],
  [
    /^Choose any number of permanents and\/or players for proliferate$/,
    'kies wie en wat er een extra fiche krijgt (proliferate)',
  ],
  [/^.+ activated (.+) - Choose a mode$/s, 'Kies wat $1 doet'],
  [/^Do you want to choose modes\?$/, 'Wil je er iets van kiezen?'],
  [/^Divide cards into two piles$/, 'Verdeel de kaarten in twee stapels'],
  [/^Choose a pile$/, 'Kies een stapel'],
  [/^Delve how many cards\?$/, 'Met hoeveel kaarten uit je kerkhof betaal je (delve)?'],
  [/^Exile which card\((.+)\)\?$/, 'Welke kaart verban je? ($1)'],
  [
    /^Choose order of cards to put into the library \(Closest to top\)$/,
    'Volgorde op je stapel, bovenste eerst',
  ],
  [/^Select order for simultaneous abilities \(Resolve first\)$/, 'Welk effect gaat eerst?'],
  [/^Select Mana to Produce$/, 'Welke mana wil je?'],
  [
    /^Select a card from your (?:battlefield|side of the battlefield)$/,
    'kies een van je kaarten op tafel',
  ],
  [/^Select a card from your hand$/, 'kies een kaart uit je hand'],
  [/^Select a card from your graveyard$/, 'kies een kaart uit je kerkhof'],
  [/^Select a card to play$/, 'kies een kaart om te spelen'],
  [/^Select up to (\d+) cards from your (?:library)$/, 'kies tot $1 kaarten uit je deck'],
  [/^Select up to (\d+) cards from your hand$/, 'kies tot $1 kaarten uit je hand'],
  [/^Select (\d+) more cards? to discard\.$/, 'leg nog $1 kaart(en) af'],
  [/^Discard (\d+) card\(s\)$/, 'leg $1 kaart(en) af'],
  [/^Select a creature to tap\.$/, 'tik wezens aan om te tappen'],
  [/^Select (?:an? |a\(n\) )?(.+?) to (?:tap|sacrifice) \(0 left\)$/, 'genoeg gekozen'],
  [/^Select (?:an? )?(.+?) to sacrifice \((\d+) left\)$/, 'kies wat je opoffert: $1 (nog $2)'],
  [/^Select (up to )?(\d+) (.+?)\(s\) to sacrifice\.$/, 'kies wat je opoffert: $2 $3'],
  [/^Select a\(n\) (.+?) to tap \((\d+) left\)$/, 'kies wat je tapt: $1 (nog $2)'],
  [/^Tap creature\?$/, 'Wil je een wezen tappen om te betalen?'],
  [/^Tap or untap (.+)\?$/s, '$1 tappen of rechtzetten?'],
  [/^Exile (.+)\?$/s, 'Wil je $1 verbannen?'],
  [/^Do you want to play (.+)\?$/s, 'Wil je $1 spelen?'],
  [/^Do you want to sacrifice\?$/, 'Wil je iets opofferen?'],
  [/^Do you want to attach (.+) to (.+)\?$/s, 'Wil je $1 aan $2 geven?'],
  [/^Search your (?:library)\?$/, 'Wil je in je stapel zoeken?'],
  [/^Search your hand\?$/, 'Wil je in je hand zoeken?'],
  [/^Reveal cards to other players\?$/, 'Wil je de kaarten aan de anderen laten zien?'],
  [/^Looking at cards in your library$/, 'Kaarten uit je stapel'],
  [/^(.+) - Revealing cards from (?:.+)$/s, '$1: deze kaarten worden getoond'],
  [/^(.+) picked card\(s\) from .+$/s, '$1 koos deze kaarten'],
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
  const target = /^(.+?) - .*\n\n(Select target .+)$/s.exec(text);
  if (target) {
    return `${target[1]}: ${askText(i18n, target[2])}`;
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
  return kind.startsWith('InputSelect') ? shortText(i18n, text) : askText(i18n, text);
}

/** `{2}{B}` wordt `2 B`. */
export function manaText(cost: string): string {
  return cost.replace(/\{([^}]+)\}/g, '$1 ').trim();
}
