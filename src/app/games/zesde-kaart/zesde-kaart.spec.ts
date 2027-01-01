import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { pointsOf, sumPoints } from './number-card';
import { ZesdeKaart, ZesdeKaartView } from './zesde-kaart';

function seat(seatNo: number, name: string): SeatView {
  return {
    seatNo,
    kind: 'human',
    name,
    isCreator: seatNo === 0,
    isPromoted: false,
    botLevel: null,
    isAway: false,
    isReady: true,
  };
}

const ROWS = [[10], [20, 22], [40, 41, 42, 43, 44], [90]];

function player(seatNo: number, points = 0, chosen = false, roundPoints = 0) {
  return { seat: seatNo, points, roundPoints, chosen };
}

function view(overrides: Partial<ZesdeKaartView> = {}): ZesdeKaartView {
  return {
    round: 1,
    end: '66',
    phase: 'choose',
    rows: ROWS,
    players: [player(0), player(1)],
    hand: [5, 45, 55],
    yourChoice: null,
    queue: [],
    ...overrides,
  };
}

async function render(state: ZesdeKaartView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(ZesdeKaart);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', [seat(0, 'Percy'), seat(1, 'Anna')]);
  set('mySeatNo', 0);
  set('activeSeats', inputs['activeSeats'] ?? [0, 1]);
  set('events', inputs['events'] ?? [{ seq: 1, type: 'dealt', round: 1, rows: ROWS }]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const buttons = (selector: string) => [...el.querySelectorAll<HTMLButtonElement>(selector)];
  return {
    el,
    fixture,
    set,
    submit,
    busy: () => TestBed.inject(GamePlayback).busy(),
    hand: () => buttons('.hand__card'),
    takeRows: () => buttons('.row__take'),
    tap: async (button: HTMLButtonElement) => {
      button.click();
      await fixture.whenStable();
    },
    row: (index: number) =>
      el.querySelectorAll('.row')[index].querySelector('.sr-only')?.textContent,
    points: () => [...el.querySelectorAll('.player__points')].map((node) => node.textContent),
    message: () => el.querySelector('.zesde__message')?.firstChild?.textContent?.trim(),
    detail: () => el.querySelector('.zesde__message .sr-only')?.textContent,
    advance: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    },
  };
}

const DEALT = { seq: 1, type: 'dealt', round: 1, rows: ROWS };
const REVEALED = {
  seq: 2,
  type: 'revealed',
  cards: [
    { seat: 1, card: 11 },
    { seat: 0, card: 45 },
  ],
};
const ROWS_1 = [[10, 11], [20, 22], [40, 41, 42, 43, 44], [90]];
const ROWS_2 = [[10, 11], [20, 22], [45], [90]];
const PLACED_1 = {
  seq: 3,
  type: 'placed',
  seat: 1,
  card: 11,
  row: 0,
  points: 0,
  total: 3,
  rows: ROWS_1,
};
const PLACED_2 = {
  seq: 4,
  type: 'placed',
  seat: 0,
  card: 45,
  row: 2,
  points: 11,
  total: 13,
  rows: ROWS_2,
};
const AFTER = { rows: ROWS_2, hand: [5, 55], players: [player(0, 13), player(1, 3)] };

describe('ZesdeKaart', () => {
  afterEach(() => vi.useRealTimers());

  it('telt dezelfde strafpunten als de server', () => {
    expect(sumPoints(Array.from({ length: 104 }, (_, index) => index + 1))).toBe(171);
    expect([55, 66, 50, 65, 104].map(pointsOf)).toEqual([7, 5, 3, 2, 1]);
  });

  it('speelt een kaart pas na de tweede tik', async () => {
    const { hand, tap, submit, message, row } = await render(view());
    expect(message()).toBe('Ronde 1. Kies een kaart.');
    expect(hand()[2].getAttribute('aria-label')).toBe('55, strafpunten: 7');
    expect(row(1)).toBe('Rij 2: 20, 22. Strafpunten: 8.');

    await tap(hand()[1]);
    expect(message()).toBe('Tik nog een keer op 45 om hem te spelen.');
    expect(submit).not.toHaveBeenCalled();
    await tap(hand()[1]);
    expect(submit).toHaveBeenCalledWith({ type: 'choose', card: 45 });
  });

  it('wacht na je keuze op de anderen en toont wie al gekozen heeft', async () => {
    const { hand, message, el } = await render(
      view({ yourChoice: 45, players: [player(0, 0, true), player(1)] }),
      { activeSeats: [1] },
    );

    expect(hand().every((card) => card.disabled)).toBe(true);
    expect(hand()[1].getAttribute('aria-pressed')).toBe('true');
    expect(message()).toBe('Je koos 45. Even wachten op de anderen.');
    expect(el.querySelectorAll('.player__chosen')).toHaveLength(1);
  });

  it('houdt je keuze als alleen een ander kiest', async () => {
    const { hand, tap, set, fixture } = await render(view());
    await tap(hand()[0]);
    set('view', view({ players: [player(0), player(1, 0, true)] }));
    await fixture.whenStable();

    expect(hand()[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('laat je met een te lage kaart een rij kiezen', async () => {
    const queue = [
      { seat: 0, card: 5 },
      { seat: 1, card: 21 },
    ];
    const { takeRows, tap, message, submit, el, hand } = await render(
      view({ phase: 'takeRow', queue }),
      {
        activeSeats: [0],
      },
    );
    expect(message()).toBe('Jouw 5 is lager dan alle rijen. Kies een rij om te pakken.');
    // Je hand blijft zichtbaar, want die bepaalt welke rij je het best pakt.
    expect(el.querySelectorAll('.queue li')).toHaveLength(2);
    expect(hand().map((card) => card.disabled)).toEqual([true, true, true]);

    await tap(takeRows()[1]);
    expect(message()).toBe('Rij 2 kost 8 strafpunten. Tik nog een keer om te pakken.');
    await tap(takeRows()[1]);
    expect(submit).toHaveBeenCalledWith({ type: 'takeRow', row: 1 });
  });

  it('geeft de focus terug aan de gekozen rij als de zet mislukt', async () => {
    const { takeRows, tap, el, set, fixture } = await render(
      view({ phase: 'takeRow', queue: [{ seat: 0, card: 5 }] }),
      { activeSeats: [0] },
    );
    document.body.append(el);
    try {
      set('submit', async () => {
        set('disabled', true);
        await fixture.whenStable();
        set('disabled', false);
      });
      await tap(takeRows()[1]);
      takeRows()[1].focus();
      await tap(takeRows()[1]);
      await fixture.whenStable();
      expect(document.activeElement).toBe(takeRows()[1]);
    } finally {
      el.remove();
    }
  });

  it('laat zien dat een ander een rij kiest', async () => {
    const { takeRows, message } = await render(
      view({ phase: 'takeRow', queue: [{ seat: 1, card: 4 }] }),
      { activeSeats: [1] },
    );

    expect(takeRows()).toHaveLength(0);
    expect(message()).toBe('De 4 van Anna is lager dan alle rijen. Anna kiest een rij.');
  });

  it('legt de kaarten een voor een aan, met de punten van dat moment', async () => {
    const { set, fixture, row, points, message, detail, busy, advance, hand } =
      await render(view());
    vi.useFakeTimers();
    set('events', [DEALT, REVEALED, PLACED_1, PLACED_2]);
    set('view', view({ ...AFTER, players: [player(0, 13), player(1, 3)] }));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(busy()).toBe(true);
    expect(message()).toBe('Iedereen heeft gekozen.');
    expect(detail()).toBe('Anna: 11, Percy: 45');
    expect(row(0)).toBe('Rij 1: 10. Strafpunten: 3.');
    expect(points()).toEqual(['2', '3']);
    expect(hand()).toHaveLength(0);

    await advance(1200);
    expect(row(0)).toBe('Rij 1: 10, 11. Strafpunten: 8.');
    await advance(700);
    expect(message()).toBe('Jij pakt rij 3: 11 strafpunten.');
    expect(points()).toEqual(['13', '3']);

    await advance(1600);
    expect(busy()).toBe(false);
    expect(hand().map((card) => card.disabled)).toEqual([false, false]);
  });

  it('toont na een ronde de tussenstand tot je verder gaat', async () => {
    const { set, fixture, el, advance, row, busy, hand, message } = await render(view());
    vi.useFakeTimers();
    const scores = [
      { seat: 0, round: 13, total: 30 },
      { seat: 1, round: 3, total: 3 },
    ];
    const next = [[1], [2], [3], [4]];
    set('events', [
      DEALT,
      { seq: 5, type: 'roundEnded', round: 1, scores },
      { seq: 6, type: 'dealt', round: 2, rows: next },
    ]);
    set('view', view({ round: 2, rows: next }));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(el.querySelector('caption')).toBeNull();
    await advance(3000);
    expect(el.querySelector('caption')?.textContent?.trim()).toBe('Stand na ronde 1');
    expect([...el.querySelectorAll('tbody th')].map((node) => node.textContent)).toEqual([
      'Anna',
      'Percy',
    ]);
    await advance(60_000);
    expect(row(0)).toContain('10');
    // Het spel wacht op jou, dus het speelscherm meldt niet dat er een zet getoond wordt.
    expect(busy()).toBe(false);
    expect(message()).toBe('Stand na ronde 1');

    el.querySelector<HTMLButtonElement>('dg-round-nav .button')!.click();
    await advance(1);
    expect(el.querySelector('.summary')).toBeNull();
    expect(row(0)).toContain('Rij 1: 1.');
    expect(busy()).toBe(false);
    expect(hand()).toHaveLength(3);
  });

  it('toont de eindstand zonder verder-knop', async () => {
    const { el, hand } = await render(
      view({ phase: 'over', hand: [], players: [player(0, 70, false, 9), player(1, 12)] }),
      { activeSeats: [] },
    );

    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(el.querySelector('dg-round-nav')?.textContent?.trim()).toBe('Bekijk de tafel');
    expect(hand()).toHaveLength(0);
  });

  it('speelt een zet die tijdens het afspelen binnenkomt daarna af', async () => {
    const { set, fixture, advance, row, busy } = await render(view());
    vi.useFakeTimers();
    set('events', [DEALT, REVEALED, PLACED_1]);
    set('view', view(AFTER));
    fixture.detectChanges();
    await advance(1300);
    set('events', [DEALT, REVEALED, PLACED_1, PLACED_2]);
    fixture.detectChanges();
    await advance(700);
    expect(row(2)).toContain('45');
    await advance(1600);
    expect(busy()).toBe(false);
  });

  it('stopt met afspelen als de speler weggaat', async () => {
    const { set, fixture, advance } = await render(view());
    vi.useFakeTimers();
    set('events', [DEALT, REVEALED, PLACED_1, PLACED_2]);
    fixture.detectChanges();
    await advance(100);
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('legt het gekozen einde uit, ook in het Engels', async () => {
    const { el } = await render(view({ end: 'three-rounds' }), { lang: 'en' });

    expect(el.querySelector('.zesde__help')?.textContent).toContain('three rounds');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined, { events: [] })).hand()).toHaveLength(0);
  });
});
