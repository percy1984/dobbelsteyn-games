/**
 * Thema's van Drie op een rij: alleen data, geen logica. Het thema bepaalt hoe abstracte
 * steentypes 0..n-1 en spelelementen eruitzien, en heeft geen invloed op het bord.
 * Ontbreekt een afbeelding in een thema, dan valt het spel terug op het basisthema.
 */
import type { MechanicId, Special } from '../engine/types';
import type { GameTextKey } from '../i18n/nl';

export type ThemeId = 'facet' | 'goudrand' | 'halloween' | 'xmas' | 'easter' | 'dice';

export interface ThemeCredit {
  readonly asset: string;
  readonly author: string;
  readonly license: string;
  readonly url: string;
}

export interface ThemeManifest {
  readonly id: ThemeId | 'base';
  readonly nameKey: GameTextKey;
  /** Lokale SVG-paden, index = steentype. Lengte = maximaal aantal soorten in dit thema. */
  readonly tiles: readonly string[];
  /** Voor de schermlezer, bijvoorbeeld "rode cirkel". */
  readonly tileLabels: readonly GameTextKey[];
  /** Speciale stenen (ontbreekt: basisthema). Bom en kruis liggen als laag over de steen. */
  readonly specials?: Readonly<Record<Special, string>>;
  readonly hammer?: string;
  /** Afbeeldingen van spelelementen; meerdere voor varianten (bijv. ketting 1 en 2, altaar uit en aan). */
  readonly mechanics?: Partial<Record<MechanicId, string | readonly string[]>>;
  /** Bordkleur, goud, zilver, accent, tekst (CSS-variabelen op het bord). */
  readonly cssVars: Readonly<Record<string, string>>;
  readonly credits: readonly ThemeCredit[];
  /** Nog niet af: niet te kiezen in de lobby. */
  readonly todo?: boolean;
}

const DIR = 'games/drie-op-een-rij/themes';
const OWN_WORK: ThemeCredit = {
  asset: 'Stenen en objecten (SVG)',
  author: 'Dobbelsteyn Games',
  license: 'Eigen werk',
  url: '',
};

const LABELS: readonly GameTextKey[] = [
  'steen.0',
  'steen.1',
  'steen.2',
  'steen.3',
  'steen.4',
  'steen.5',
  'steen.6',
];

const range = (n: number, path: (k: number) => string) =>
  Array.from({ length: n }, (_, k) => path(k));

/** Neutraal basisthema met een afbeelding voor elk gebouwd spelelement. */
export const BASE_THEME: ThemeManifest = {
  id: 'base',
  nameKey: 'thema.base',
  tiles: range(7, (k) => `${DIR}/base/steen-${k}.svg`),
  tileLabels: LABELS,
  specials: {
    bom: `${DIR}/base/bom.svg`,
    kruis: `${DIR}/base/kruis.svg`,
    ster: `${DIR}/base/ster.svg`,
  },
  hammer: `${DIR}/base/hamer.svg`,
  mechanics: {
    rotsblok: `${DIR}/base/rotsblok.svg`,
    muntblok: `${DIR}/base/muntblok.svg`,
    ketting: [`${DIR}/base/ketting.svg`, `${DIR}/base/ketting2.svg`],
    veer: `${DIR}/base/veer.svg`,
    amulet: `${DIR}/base/amulet.svg`,
    altaar: [`${DIR}/base/altaar.svg`, `${DIR}/base/altaarAan.svg`],
    verborgenSchat: [`${DIR}/base/schat.svg`, `${DIR}/base/schatOpen.svg`],
    kleurblok: `${DIR}/base/kleurblok.svg`,
    hars: `${DIR}/base/hars.svg`,
    schild: `${DIR}/base/schild.svg`,
    muur: `${DIR}/base/muur.svg`,
    olie: `${DIR}/base/olie.svg`,
    oliebron: `${DIR}/base/oliebron.svg`,
    goudzakje: `${DIR}/base/goudzakje.svg`,
    portaal: [`${DIR}/base/portaalIn.svg`, `${DIR}/base/portaalUit.svg`],
    lopendeBand: `${DIR}/base/band.svg`,
    stekelbol: [`${DIR}/base/stekelbol.svg`, `${DIR}/base/stekelbolV.svg`],
    pers: `${DIR}/base/pers.svg`,
    waterklok: `${DIR}/base/waterklok.svg`,
    reiziger: [`${DIR}/base/reiziger.svg`, `${DIR}/base/uitgang.svg`, `${DIR}/base/pad.svg`],
    grootBlok: [`${DIR}/base/taart.svg`, `${DIR}/base/emmer.svg`, `${DIR}/base/doos.svg`],
    tijdbom: `${DIR}/base/tijdbom.svg`,
    klimmer: `${DIR}/base/klimmer.svg`,
  },
  cssVars: {
    '--dor-frame': '#9a63ff',
    '--dor-board': '#1a0c42',
    '--dor-cell': '#33206f',
    '--dor-gold': '#e0b43a',
    '--dor-gold-edge': '#8a6400',
    '--dor-silver': '#c3c9d4',
    '--dor-silver-edge': '#5d6472',
    '--dor-accent': '#ffd54a',
  },
  credits: [OWN_WORK],
};

export const FACET: ThemeManifest = {
  id: 'facet',
  nameKey: 'thema.facet',
  tiles: range(7, (k) => `${DIR}/facet/steen-${k}.svg`),
  tileLabels: LABELS,
  cssVars: BASE_THEME.cssVars,
  credits: [OWN_WORK],
};

/** Warm en afgerond, met een gouden rand. */
export const GOUDRAND: ThemeManifest = {
  id: 'goudrand',
  nameKey: 'thema.goudrand',
  tiles: range(7, (k) => `${DIR}/goudrand/steen-${k}.svg`),
  tileLabels: LABELS,
  cssVars: {
    ...BASE_THEME.cssVars,
    '--dor-frame': '#e0a53a',
    '--dor-board': '#3a2716',
    '--dor-cell': '#4d3520',
    '--dor-accent': '#ffe08a',
  },
  credits: [OWN_WORK],
};

/**
 * Thema's die nog niet af zijn: de structuur staat klaar, de tekeningen nog niet. Tot dan gebruiken
 * ze de stenen van het basisthema en zijn ze niet te kiezen (`todo`). Vullen:
 * 1. Teken of kies per steensoort een plaatje in een eigen vorm én kleur (zie het voorstel per thema).
 * 2. Zet ze in public/games/drie-op-een-rij/themes/<id>/ en vul `tiles`, `tileLabels` en `credits`.
 * 3. Haal `todo` weg. Zet assets van anderen via scripts/fetch-assets.mjs neer (CREDITS.md).
 */
function todoTheme(id: ThemeId, nameKey: GameTextKey, kinds = 7): ThemeManifest {
  return {
    id,
    nameKey,
    // TODO: eigen stenen voor dit thema.
    tiles: BASE_THEME.tiles.slice(0, kinds),
    tileLabels: LABELS.slice(0, kinds),
    cssVars: BASE_THEME.cssVars,
    // TODO: naamsvermelding per gebruikt bestand (auteur, licentie, bron).
    credits: [],
    todo: true,
  };
}

/** Halloween: pompoen, spookje, vleermuis, spin, snoepje, lolly, maan. */
export const HALLOWEEN = todoTheme('halloween', 'thema.halloween');
/** Kerst: kerstboom, cadeautje, ster, bel, sneeuwvlok, sneeuwpop, sok. */
export const XMAS = todoTheme('xmas', 'thema.xmas');
/** Pasen: zeven paaseieren, elk met een eigen kleur en patroon. */
export const EASTER = todoTheme('easter', 'thema.easter');
/** Dobbelstenen: vlakken 1 tot en met 6, elk vlak een eigen kleur. Maximaal 6 soorten. */
export const DICE = todoTheme('dice', 'thema.dice', 6);

/** Thema's in de lobby. Thema's met `todo` zijn nog niet af. */
export const THEMES: readonly ThemeManifest[] = [FACET, GOUDRAND, HALLOWEEN, XMAS, EASTER, DICE];

/** Thema's die de speler kan kiezen. */
export const SELECTABLE_THEMES: readonly ThemeManifest[] = THEMES.filter((theme) => !theme.todo);

export const DEFAULT_THEME: ThemeId = 'facet';

export function themeById(id: string): ThemeManifest {
  return THEMES.find((theme) => theme.id === id && !theme.todo) ?? FACET;
}

/** Afbeelding van een spelelement in dit thema, met terugval op het basisthema. */
export function mechanicImage(theme: ThemeManifest, id: MechanicId, variant = 0): string | null {
  const value = theme.mechanics?.[id] ?? BASE_THEME.mechanics?.[id];
  if (!value) {
    return null;
  }
  if (typeof value === 'string') {
    return value;
  }
  return value[Math.min(variant, value.length - 1)] ?? null;
}

export function tileImage(theme: ThemeManifest, type: number): string {
  return theme.tiles[type] ?? BASE_THEME.tiles[type] ?? BASE_THEME.tiles[0];
}

export function tileLabel(theme: ThemeManifest, type: number): GameTextKey {
  return theme.tileLabels[type] ?? BASE_THEME.tileLabels[type] ?? 'steen.0';
}

export function specialImage(theme: ThemeManifest, special: Special): string {
  return theme.specials?.[special] ?? BASE_THEME.specials?.[special] ?? BASE_THEME.tiles[0];
}

export function hammerImage(theme: ThemeManifest): string {
  return theme.hammer ?? BASE_THEME.hammer ?? BASE_THEME.tiles[0];
}
