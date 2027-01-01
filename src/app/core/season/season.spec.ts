import { TestBed } from '@angular/core/testing';
import { Season } from './season';

/** Opent de app op deze dag, met wat er nog in de browser staat. */
function openOn(year: number, month: number, date: number): Season {
  vi.setSystemTime(new Date(year, month - 1, date, 12));
  TestBed.resetTestingModule();
  return TestBed.inject(Season);
}

describe('Season', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('volgt de datum', () => {
    expect(openOn(2027, 12, 24).look()).toBe('kerst');
    expect(openOn(2027, 7, 24).look()).toBe('zomer');
  });

  it('wisselt ook als de app open blijft staan', () => {
    const season = openOn(2027, 12, 26);
    vi.advanceTimersByTime(13 * 3_600_000);
    expect(season.look()).toBe('oud-en-nieuw');
  });

  it('houdt een eigen keuze vast tot er een nieuwe periode ingaat', () => {
    openOn(2027, 12, 10).pick('pasen');

    expect(openOn(2027, 12, 26).look()).toBe('pasen');
    expect(openOn(2027, 12, 27).look()).toBe('oud-en-nieuw');
    expect(openOn(2028, 1, 1).look()).toBe('nieuwjaar');
  });

  it('wisselt niet vanzelf als je dat uitzet, en volgt de datum weer als je het aanzet', () => {
    const season = openOn(2027, 12, 10);
    season.pick('winter');
    season.setAuto(false);

    const later = openOn(2028, 7, 1);
    expect(later.look()).toBe('winter');
    later.setAuto(true);
    expect(later.look()).toBe('zomer');
  });

  it('slaat een uitgezet feest over, ook volgend jaar', () => {
    openOn(2027, 12, 22).allow('kerst', false);

    expect(openOn(2027, 12, 25).look()).toBe('winter');
    expect(openOn(2028, 12, 25).look()).toBe('winter');
    const season = openOn(2028, 12, 25);
    // Zelf kiezen mag nog steeds.
    season.pick('kerst');
    expect(season.look()).toBe('kerst');
    season.follow();
    season.allow('kerst', true);
    expect(season.look()).toBe('kerst');
  });

  it('kan tegen rommel in de opslag', () => {
    for (const junk of ['{', '5', '{"auto":false,"pick":{"look":"x"},"off":["y"]}']) {
      localStorage.setItem('dg.season', junk);
      expect(openOn(2027, 7, 1).look(), junk).toBe('zomer');
    }
  });
});
