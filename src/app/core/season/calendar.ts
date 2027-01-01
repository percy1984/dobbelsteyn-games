/** De vier jaargetijden: samen het hele jaar, voor als er niets bijzonders is. */
export const SEASONS = ['winter', 'lente', 'zomer', 'herfst'] as const;
/** De bijzondere dagen, in de volgorde van het jaar. */
export const EVENTS = [
  'nieuwjaar',
  'carnaval',
  'valentijn',
  'st-patrick',
  'pasen',
  'koningsdag',
  'dag-van-de-arbeid',
  'bevrijdingsdag',
  'hemelvaart',
  'moederdag',
  'pinksteren',
  'vaderdag',
  'belgie',
  'maria-hemelvaart',
  'school',
  'dierendag',
  'halloween',
  'allerheiligen',
  'sint-maarten',
  'wapenstilstand',
  'sinterklaas',
  'kerst',
  'oud-en-nieuw',
] as const;
export const THEMES = [...SEASONS, ...EVENTS] as const;

export type SeasonName = (typeof SEASONS)[number];
export type EventName = (typeof EVENTS)[number];
export type Theme = (typeof THEMES)[number];
/** `geen`: het gewone uiterlijk, zonder thema. */
export type Look = Theme | 'geen';

/** Een dag als heel getal (dagen sinds 1970), zonder gedoe met tijdzones en zomertijd. */
export type Day = number;

/**
 * Van en tot en met; `main` is de feestdag zelf, die gaat voor als twee periodes overlappen. Zonder
 * `main` wijkt het thema voor een ander feest op dezelfde dag.
 */
export interface Period {
  readonly from: Day;
  readonly to: Day;
  readonly main?: readonly [Day, Day];
}

const DAY_MS = 86_400_000;
const day = (year: number, month: number, date: number): Day =>
  Date.UTC(year, month - 1, date) / DAY_MS;
/** 0 is zondag. */
const weekday = (value: Day): number => (((value + 4) % 7) + 7) % 7;
/** De eerste keer dat het die dag van de week is, op of na `from`. */
const onOrAfter = (from: Day, week: number): Day => from + ((week - weekday(from) + 7) % 7);

/** De dag op de klok van de speler. */
export function dayOf(date: Date): Day {
  return day(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function dateOf(value: Day): Date {
  return new Date(value * DAY_MS);
}

/** Eerste paasdag, met de formule van Meeus, Jones en Butcher voor de gregoriaanse kalender. */
export function easter(year: number): Day {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - d + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return day(year, Math.floor(n / 31), (n % 31) + 1);
}

/** Een periode rond een of meer feestdagen, met dagen ervoor en erna. */
function around(first: Day, last: Day, before: number, after = 0): Period {
  return { from: first - before, to: last + after, main: [first, last] };
}

/** Wanneer een bijzondere dag in dit jaar valt. */
const EVENT_PERIODS: Readonly<Record<EventName, (year: number) => Period>> = {
  nieuwjaar: (y) => around(day(y, 1, 1), day(y, 1, 1), 0, 5),
  // Zondag tot en met dinsdag, zeven weken voor Pasen.
  carnaval: (y) => around(easter(y) - 49, easter(y) - 47, 14, 7),
  valentijn: (y) => around(day(y, 2, 14), day(y, 2, 14), 3),
  // De viering is altijd op 17 maart, ook als de kerk haar eigen feest om de Goede Week heen schuift.
  'st-patrick': (y) => around(day(y, 3, 17), day(y, 3, 17), 3),
  pasen: (y) => around(easter(y), easter(y) + 1, 14),
  koningsdag: (y) => {
    // Valt 27 april op zondag, dan is het feest op zaterdag.
    const date = day(y, 4, 27);
    const party = weekday(date) === 0 ? date - 1 : date;
    return around(party, party, 6);
  },
  'dag-van-de-arbeid': (y) => around(day(y, 5, 1), day(y, 5, 1), 0),
  bevrijdingsdag: (y) => around(day(y, 5, 5), day(y, 5, 5), 0),
  // De veertigste paasdag, altijd een donderdag.
  hemelvaart: (y) => around(easter(y) + 39, easter(y) + 39, 1),
  // De tweede zondag van mei en de derde zondag van juni. In België is Vaderdag een week eerder: de
  // eerste dag van deze periode.
  moederdag: (y) => around(onOrAfter(day(y, 5, 8), 0), onOrAfter(day(y, 5, 8), 0), 7),
  vaderdag: (y) => around(onOrAfter(day(y, 6, 15), 0), onOrAfter(day(y, 6, 15), 0), 7),
  pinksteren: (y) => around(easter(y) + 49, easter(y) + 50, 2),
  belgie: (y) => around(day(y, 7, 21), day(y, 7, 21), 3),
  'maria-hemelvaart': (y) => around(day(y, 8, 15), day(y, 8, 15), 3),
  school: (y) => around(day(y, 8, 31), day(y, 8, 31), 13),
  dierendag: (y) => around(day(y, 10, 4), day(y, 10, 4), 0),
  halloween: (y) => around(day(y, 10, 31), day(y, 10, 31), 6),
  'sint-maarten': (y) => around(day(y, 11, 11), day(y, 11, 11), 3),
  // Met Allerzielen erbij.
  allerheiligen: (y) => around(day(y, 11, 1), day(y, 11, 1), 0, 1),
  // Zelfde dag als Sint-Maarten; dat gaat voor, tenzij de speler het uitzet.
  wapenstilstand: (y) => ({ from: day(y, 11, 11), to: day(y, 11, 11) }),
  // Vanaf de zaterdag halverwege november, rond de intocht.
  sinterklaas: (y) => {
    const eve = day(y, 12, 5);
    return around(eve, eve, eve - onOrAfter(day(y, 11, 12), 6));
  },
  kerst: (y) => around(day(y, 12, 25), day(y, 12, 26), 19),
  'oud-en-nieuw': (y) => around(day(y, 12, 31), day(y, 12, 31), 4),
};

/** Maand en dag waarop een jaargetijde begint; het duurt tot het volgende. */
const SEASON_STARTS: readonly (readonly [SeasonName, number, number])[] = [
  ['lente', 3, 15],
  ['zomer', 6, 21],
  ['herfst', 9, 23],
  ['winter', 12, 21],
];

function seasonOf(value: Day): SeasonName {
  const year = dateOf(value).getUTCFullYear();
  return (
    SEASON_STARTS.filter(([, month, date]) => day(year, month, date) <= value).at(-1)?.[0] ??
    'winter'
  );
}

/**
 * Het thema dat bij deze dag hoort. Een bijzondere dag gaat voor het jaargetijde. Overlappen er twee,
 * dan wint de feestdag zelf (bij twee tegelijk die met de minste dagen: Moederdag op eerste pinksterdag)
 * en anders de kortste periode: Valentijn valt zo niet weg in carnaval.
 * Thema's in `off` doen niet mee.
 */
export function themeOn(value: Day, off: readonly Theme[] = []): Look {
  const year = dateOf(value).getUTCFullYear();
  const now = EVENTS.filter((name) => !off.includes(name))
    .map((name) => ({ name, ...EVENT_PERIODS[name](year) }))
    .filter(({ from, to }) => from <= value && value <= to)
    .map(({ name, from, to, main }) => ({
      name,
      // Hoeveel dagen het feest zelf duurt; buiten het feest meer dan elk feest.
      main: main && main[0] <= value && value <= main[1] ? main[1] - main[0] : 99,
      length: to - from,
    }))
    .sort((a, b) => a.main - b.main || a.length - b.length);
  if (now.length > 0) {
    return now[0].name;
  }
  const season = seasonOf(value);
  return off.includes(season) ? 'geen' : season;
}

/** Is er tussen deze twee dagen een nieuwe periode ingegaan? */
export function changedBetween(from: Day, to: Day, off: readonly Theme[] = []): boolean {
  // Langer dan een half jaar duurt geen enkel thema; verder terug hoeven we niet te kijken.
  if (to < from || to - from > 190) {
    return true;
  }
  const theme = themeOn(to, off);
  for (let value = from; value < to; value++) {
    if (themeOn(value, off) !== theme) {
      return true;
    }
  }
  return false;
}

/** De lopende of eerstvolgende periode van een thema, om te laten zien wanneer het langskomt. */
export function nextPeriod(theme: Theme, today: Day): readonly [Day, Day] {
  const year = dateOf(today).getUTCFullYear();
  const start = SEASON_STARTS.findIndex(([name]) => name === theme);
  const periodIn = (y: number): readonly [Day, Day] => {
    if (start < 0) {
      const { from, to } = EVENT_PERIODS[theme as EventName](y);
      return [from, to];
    }
    const [, month, date] = SEASON_STARTS[start];
    const [, nextMonth, nextDate] = SEASON_STARTS[(start + 1) % SEASON_STARTS.length];
    return [day(y, month, date), day(nextMonth < month ? y + 1 : y, nextMonth, nextDate) - 1];
  };
  return [year - 1, year, year + 1].map(periodIn).find(([, to]) => to >= today)!;
}
