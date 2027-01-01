import { Theme } from '../../core/season/calendar';
import { ArtName } from './season-art.data';

/** Hoe de losse versiering beweegt: naar beneden dwarrelen, opstijgen of op de plek twinkelen. */
export type Motion = 'fall' | 'rise' | 'twinkle';
/** Waar een poppetje de versiering draagt: op het hoofd, achter het oor of onder de neus. */
export type HatPlace = 'top' | 'side' | 'lip';

export interface SeasonLook {
  /** Wat er om en om aan de slinger hangt. */
  readonly garland: readonly ArtName[];
  readonly drift: readonly ArtName[];
  readonly motion: Motion;
  /** Drie dingen op de banner; het middelste staat vooraan en is ook het beeld in de themakiezer. */
  readonly props: readonly [ArtName, ArtName, ArtName];
  readonly hat: ArtName;
  readonly place: HatPlace;
}

/** Hoe elk thema is aangekleed. De kleuren staan in `src/styles/_seasons.scss`. */
export const SEASON_LOOKS: Readonly<Record<Theme, SeasonLook>> = {
  nieuwjaar: {
    garland: ['firework', 'star', 'firework-blue', 'clock'],
    drift: ['paper-yellow', 'star', 'paper-red', 'firework-blue'],
    motion: 'fall',
    props: ['glass', 'firework', 'clock'],
    hat: 'party',
    place: 'top',
  },
  'oud-en-nieuw': {
    garland: ['star', 'rocket', 'firework', 'clock'],
    drift: ['firework', 'firework-blue', 'star'],
    motion: 'twinkle',
    props: ['rocket', 'clock', 'oliebol'],
    hat: 'party',
    place: 'top',
  },
  winter: {
    garland: ['flake', 'snow', 'flake', 'snow'],
    drift: ['snow', 'flake', 'snow'],
    motion: 'fall',
    props: ['pine-snow', 'snowman', 'pine-snow'],
    hat: 'beanie',
    place: 'top',
  },
  kerst: {
    garland: ['bauble', 'star', 'bauble-gold', 'bell'],
    drift: ['snow', 'star', 'snow', 'flake'],
    motion: 'fall',
    props: ['gift', 'pine-star', 'snowman'],
    hat: 'santa',
    place: 'top',
  },
  carnaval: {
    garland: ['paper-red', 'mask', 'paper-yellow', 'balloon', 'paper-green', 'trumpet'],
    drift: ['paper-red', 'paper-yellow', 'paper-green'],
    motion: 'fall',
    props: ['trumpet', 'mask', 'balloon'],
    hat: 'jester',
    place: 'top',
  },
  valentijn: {
    garland: ['heart', 'rose', 'heart', 'letter'],
    drift: ['heart'],
    motion: 'rise',
    props: ['rose', 'heart', 'letter'],
    hat: 'heart',
    place: 'side',
  },
  lente: {
    garland: ['blossom', 'butterfly', 'daisy', 'tulip'],
    drift: ['petal', 'petal', 'blossom'],
    motion: 'fall',
    props: ['tulip', 'butterfly', 'daisy'],
    hat: 'daisy',
    place: 'side',
  },
  'st-patrick': {
    garland: ['clover', 'horseshoe', 'clover', 'coin'],
    drift: ['clover', 'coin', 'clover'],
    motion: 'fall',
    props: ['horseshoe', 'pot-of-gold', 'clover'],
    hat: 'leprechaun',
    place: 'top',
  },
  pasen: {
    garland: ['egg', 'egg-pink', 'blossom'],
    drift: ['petal', 'blossom'],
    motion: 'fall',
    props: ['egg', 'bunny', 'chick'],
    hat: 'bunny-ears',
    place: 'top',
  },
  koningsdag: {
    garland: ['pennant', 'flag', 'pennant', 'crown'],
    drift: ['paper-red', 'balloon-blue', 'paper-yellow'],
    motion: 'rise',
    props: ['tompouce', 'crown', 'orange'],
    hat: 'crown',
    place: 'top',
  },
  'dag-van-de-arbeid': {
    garland: ['muguet', 'cog', 'rose', 'cog'],
    drift: ['petal', 'blossom'],
    motion: 'fall',
    props: ['cog', 'muguet', 'wrench'],
    hat: 'helmet',
    place: 'top',
  },
  bevrijdingsdag: {
    garland: ['flag', 'star', 'torch'],
    drift: ['dove', 'star'],
    motion: 'rise',
    props: ['flag', 'torch', 'dove'],
    hat: 'flag',
    place: 'side',
  },
  hemelvaart: {
    garland: ['cloud', 'sun', 'butterfly'],
    drift: ['cloud', 'petal'],
    motion: 'rise',
    props: ['cloud', 'bike', 'sun'],
    hat: 'daisy',
    place: 'side',
  },
  moederdag: {
    garland: ['blossom', 'heart', 'daisy'],
    drift: ['petal', 'heart'],
    motion: 'fall',
    props: ['tea', 'bouquet', 'heart'],
    hat: 'blossom',
    place: 'side',
  },
  pinksteren: {
    garland: ['flame', 'dove', 'blossom'],
    drift: ['dove', 'petal'],
    motion: 'rise',
    props: ['flame', 'dove', 'tulip'],
    hat: 'flame',
    place: 'top',
  },
  vaderdag: {
    garland: ['tie', 'star', 'wrench', 'mug'],
    drift: ['star'],
    motion: 'twinkle',
    props: ['mug', 'tie', 'wrench'],
    hat: 'moustache',
    place: 'lip',
  },
  zomer: {
    garland: ['sun', 'ball', 'icecream', 'shades'],
    drift: ['balloon', 'sun'],
    motion: 'twinkle',
    props: ['palm', 'sun', 'icecream'],
    hat: 'sunhat',
    place: 'top',
  },
  belgie: {
    garland: ['pennant-black', 'pennant-yellow', 'pennant-red', 'fries'],
    drift: ['paper-yellow', 'paper-red', 'balloon'],
    motion: 'rise',
    props: ['waffle', 'fries', 'flag-belgium'],
    hat: 'supporter',
    place: 'top',
  },
  'maria-hemelvaart': {
    garland: ['lily', 'star', 'rose', 'star'],
    drift: ['star', 'petal', 'star'],
    motion: 'rise',
    props: ['rose', 'lily', 'star'],
    hat: 'star-crown',
    place: 'top',
  },
  school: {
    garland: ['pencil', 'apple', 'star', 'book'],
    drift: ['star', 'pencil'],
    motion: 'twinkle',
    props: ['book', 'backpack', 'pencil'],
    hat: 'cap',
    place: 'top',
  },
  herfst: {
    garland: ['leaf', 'acorn', 'leaf-gold', 'mushroom'],
    drift: ['leaf', 'leaf-gold'],
    motion: 'fall',
    props: ['mushroom', 'acorn', 'leaf'],
    hat: 'leaf',
    place: 'side',
  },
  dierendag: {
    garland: ['paw', 'fish', 'paw', 'cat'],
    drift: ['paw'],
    motion: 'twinkle',
    props: ['dog', 'cat', 'fish'],
    hat: 'ears',
    place: 'top',
  },
  halloween: {
    garland: ['pumpkin', 'bat', 'ghost', 'candy'],
    drift: ['bat', 'ghost'],
    motion: 'rise',
    props: ['ghost', 'pumpkin', 'bat'],
    hat: 'witch',
    place: 'top',
  },
  allerheiligen: {
    garland: ['mum', 'candle', 'leaf-gold'],
    drift: ['leaf-gold', 'leaf'],
    motion: 'fall',
    props: ['mum', 'candle', 'mum'],
    hat: 'mum',
    place: 'side',
  },
  'sint-maarten': {
    garland: ['lantern', 'lantern-blue', 'star'],
    drift: ['star'],
    motion: 'twinkle',
    props: ['lantern', 'moon', 'lantern-blue'],
    hat: 'star',
    place: 'side',
  },
  wapenstilstand: {
    garland: ['poppy', 'dove'],
    drift: ['poppy-petal'],
    motion: 'fall',
    props: ['poppy', 'dove', 'poppy'],
    hat: 'poppy',
    place: 'side',
  },
  sinterklaas: {
    garland: ['choco', 'gift', 'mitre', 'carrot'],
    drift: ['nut', 'nut', 'star'],
    motion: 'fall',
    props: ['gift', 'mitre', 'choco'],
    hat: 'mitre',
    place: 'top',
  },
};
