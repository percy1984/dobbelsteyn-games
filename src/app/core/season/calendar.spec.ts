import { Look, THEMES, changedBetween, dayOf, easter, nextPeriod, themeOn } from './calendar';

const on = (date: string): number => {
  const [year, month, day] = date.split('-').map(Number);
  return dayOf(new Date(year, month - 1, day, 23, 30));
};

describe('kalender van de thema’s', () => {
  it('rekent eerste paasdag goed uit', () => {
    for (const date of [
      '2024-3-31',
      '2025-4-20',
      '2026-4-5',
      '2027-3-28',
      '2028-4-16',
      '2038-4-25',
    ]) {
      expect(easter(Number(date.slice(0, 4))), date).toBe(on(date));
    }
  });

  const cases: readonly (readonly [string, Look])[] = [
    ['2027-1-1', 'nieuwjaar'],
    ['2027-1-6', 'nieuwjaar'],
    ['2027-1-7', 'winter'],
    ['2027-1-23', 'winter'],
    ['2027-1-24', 'carnaval'],
    ['2027-2-9', 'carnaval'],
    ['2027-2-14', 'valentijn'],
    ['2027-2-16', 'carnaval'],
    ['2027-2-17', 'winter'],
    ['2027-3-13', 'winter'],
    ['2027-3-14', 'st-patrick'],
    ['2027-3-17', 'st-patrick'],
    ['2027-3-18', 'pasen'],
    ['2027-3-29', 'pasen'],
    ['2027-3-30', 'lente'],
    ['2027-4-27', 'koningsdag'],
    ['2027-5-1', 'dag-van-de-arbeid'],
    ['2027-5-4', 'moederdag'],
    ['2027-5-5', 'bevrijdingsdag'],
    ['2027-5-6', 'hemelvaart'],
    ['2027-5-7', 'moederdag'],
    ['2027-5-9', 'moederdag'],
    ['2027-5-10', 'lente'],
    ['2027-5-14', 'pinksteren'],
    ['2027-5-17', 'pinksteren'],
    ['2027-5-18', 'lente'],
    // Vaderdag in België, een week eerder dan in Nederland.
    ['2027-6-13', 'vaderdag'],
    ['2027-6-20', 'vaderdag'],
    ['2027-6-21', 'zomer'],
    ['2027-7-17', 'zomer'],
    ['2027-7-21', 'belgie'],
    ['2027-7-22', 'zomer'],
    ['2027-8-12', 'maria-hemelvaart'],
    ['2027-8-15', 'maria-hemelvaart'],
    ['2027-8-17', 'zomer'],
    ['2027-8-18', 'school'],
    ['2027-9-1', 'zomer'],
    ['2027-9-23', 'herfst'],
    ['2027-10-4', 'dierendag'],
    ['2027-10-31', 'halloween'],
    ['2027-11-1', 'allerheiligen'],
    ['2027-11-2', 'allerheiligen'],
    ['2027-11-3', 'herfst'],
    ['2027-11-11', 'sint-maarten'],
    ['2027-11-12', 'herfst'],
    ['2027-11-13', 'sinterklaas'],
    ['2027-12-5', 'sinterklaas'],
    ['2027-12-6', 'kerst'],
    ['2027-12-26', 'kerst'],
    ['2027-12-27', 'oud-en-nieuw'],
    // Andere jaren, andere data.
    ['2024-2-13', 'carnaval'],
    ['2024-2-14', 'valentijn'],
    ['2026-2-15', 'carnaval'],
    ['2026-4-6', 'pasen'],
    // Hemelvaart op Bevrijdingsdag, en Moederdag op eerste pinksterdag.
    ['2016-5-4', 'hemelvaart'],
    ['2016-5-5', 'bevrijdingsdag'],
    ['2008-5-11', 'moederdag'],
    ['2008-5-12', 'pinksteren'],
    // 27 april 2031 is een zondag; dan is het feest op zaterdag.
    ['2031-4-26', 'koningsdag'],
    ['2031-4-27', 'lente'],
  ];
  for (const [date, theme] of cases) {
    it(`toont op ${date} ${theme}`, () => expect(themeOn(on(date))).toBe(theme));
  }

  it('valt terug op het jaargetijde als een feest uit staat, en op geen als dat ook uit staat', () => {
    expect(themeOn(on('2027-12-25'), ['kerst'])).toBe('winter');
    expect(themeOn(on('2027-12-10'), ['kerst'])).toBe('herfst');
    expect(themeOn(on('2027-12-25'), ['kerst', 'winter'])).toBe('geen');
  });

  it('toont op 11 november Wapenstilstand als Sint-Maarten uit staat', () => {
    expect(themeOn(on('2027-11-11'), ['sint-maarten'])).toBe('wapenstilstand');
    expect(themeOn(on('2027-11-10'), ['sint-maarten'])).toBe('herfst');
  });

  it('ziet of er een nieuwe periode is ingegaan', () => {
    expect(changedBetween(on('2027-12-7'), on('2027-12-26'))).toBe(false);
    expect(changedBetween(on('2027-12-7'), on('2027-12-27'))).toBe(true);
    // Zelfde jaargetijde, maar er zat een feest tussen.
    expect(changedBetween(on('2027-1-10'), on('2027-2-20'))).toBe(true);
    expect(changedBetween(on('2026-12-25'), on('2027-12-25'))).toBe(true);
  });

  it('weet van elk thema wanneer het weer langskomt', () => {
    expect(nextPeriod('winter', on('2027-2-1'))).toEqual([on('2026-12-21'), on('2027-3-14')]);
    expect(nextPeriod('pasen', on('2027-4-1'))).toEqual([on('2028-4-2'), on('2028-4-17')]);
    for (const theme of THEMES) {
      const [from, to] = nextPeriod(theme, on('2027-7-1'));
      expect(from <= to && to >= on('2027-7-1'), theme).toBe(true);
    }
  });
});
