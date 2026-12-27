import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Mancala, MancalaView } from './mancala';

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

const START = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];

function view(overrides: Partial<MancalaView> = {}): MancalaView {
  return {
    players: [0, 1],
    board: START,
    capture: true,
    turnSeat: 0,
    winnerSeat: null,
    lastMove: null,
    ...overrides,
  };
}

async function render(state: MancalaView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Mancala);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', [seat(0, 'Percy'), seat(1, 'Anna')]);
  set('mySeatNo', inputs['mySeatNo'] ?? 0);
  set('activeSeats', inputs['activeSeats'] ?? [0]);
  set('events', inputs['events'] ?? [{ seq: 1, type: 'started' }]);
  set('disabled', inputs['disabled'] ?? false);
  set('submit', submit);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const own = (): HTMLButtonElement[] => [...el.querySelectorAll<HTMLButtonElement>('.pit--own')];
  return {
    el,
    fixture,
    set,
    submit,
    own,
    tap: async (pit: number): Promise<void> => {
      own()[pit].click();
      await fixture.whenStable();
    },
    counts: (selector: string) =>
      [...el.querySelectorAll(selector)].map((node) => Number(node.textContent)),
    message: () => el.querySelector('.mancala__message')?.textContent?.trim(),
  };
}

const AFTER = [0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0];
const SOWN = {
  seq: 2,
  type: 'sown',
  seat: 0,
  pit: 0,
  before: START,
  path: [1, 2, 3, 4],
  after: AFTER,
  again: false,
  captured: 0,
};
const LAST = { seat: 0, pit: 0, count: 4, again: false, captured: 0 };

describe('Mancala', () => {
  afterEach(() => vi.useRealTimers());

  it('toont jouw kuiltjes als knoppen en die van de ander als plaatje', async () => {
    const { own, el, counts } = await render(view());

    expect(own()).toHaveLength(6);
    expect(own()[2].getAttribute('aria-label')).toBe('Jouw kuiltje 3: 4 stenen');
    expect(el.querySelectorAll('.pit--other')).toHaveLength(6);
    expect(el.querySelector('.store--other')?.getAttribute('aria-label')).toBe('Bak van Anna: 0');
    expect(counts('.pit__count').reduce((a, b) => a + b)).toBe(48);
  });

  it('laat de tweede speler zijn eigen helft zien', async () => {
    const board = [1, 1, 1, 1, 1, 1, 9, 2, 2, 2, 2, 2, 2, 7];
    const { own, counts } = await render(view({ board }), { mySeatNo: 1, activeSeats: [1] });

    expect(own()[0].getAttribute('aria-label')).toBe('Jouw kuiltje 1: 2 stenen');
    expect(counts('.store--own .store__count')).toEqual([7]);
  });

  it('toont na de eerste tik waar de laatste steen komt en zaait na de tweede', async () => {
    const { tap, el, submit, message } = await render(view());

    await tap(2);
    expect(el.querySelector('.store--own')?.classList).toContain('pit--landing');
    expect(message()).toBe('Je krijgt nog een beurt. Tik nog een keer om te zaaien.');
    expect(submit).not.toHaveBeenCalled();

    await tap(2);
    expect(submit).toHaveBeenCalledWith({ type: 'sow', pit: 2 });
  });

  it('slaat bij de voorspelling de bak van de ander over', async () => {
    const board = [0, 1, 1, 1, 1, 9, 0, 1, 1, 1, 1, 1, 1, 0];
    const { tap, own, message } = await render(view({ board }));

    await tap(5);
    expect(own()[1].classList).toContain('pit--landing');
    expect(message()).toBe(
      'De laatste steen komt in jouw kuiltje 2. Tik nog een keer om te zaaien.',
    );
  });

  it('vertelt vooraf dat je stenen slaat, en waar de laatste steen anders komt', async () => {
    const board = [2, 0, 0, 0, 1, 4, 3, 0, 1, 0, 5, 0, 0, 2];
    const { tap, message } = await render(view({ board }));

    await tap(0);
    expect(message()).toBe('Je pakt 6 stenen. Tik nog een keer om te zaaien.');
    await tap(5);
    expect(message()).toContain('De laatste steen komt in kuiltje 3 van Anna.');
  });

  it('zet de focus terug op het kuiltje als de zet niet gelukt is', async () => {
    const { tap, own, el, set, fixture } = await render(view());
    document.body.append(el);
    try {
      await tap(1);
      await tap(1);
      expect(document.activeElement).toBe(own()[1]);

      set('submit', async () => set('view', view({ board: AFTER })));
      await fixture.whenStable();
      await tap(1);
      expect(document.activeElement).toBe(el.querySelector('.board'));
    } finally {
      el.remove();
    }
  });

  it('houdt de keuze bij het pollen, maar laat hem los als de stand verandert', async () => {
    const { tap, set, fixture, el } = await render(view());
    await tap(1);
    set('view', view());
    await fixture.whenStable();
    expect(el.querySelectorAll('.pit--selected')).toHaveLength(1);

    set('view', view({ board: AFTER }));
    await fixture.whenStable();
    expect(el.querySelectorAll('.pit--selected')).toHaveLength(0);
  });

  it('staat lege kuiltjes en zetten buiten je beurt niet toe', async () => {
    const { own } = await render(view({ board: AFTER }));
    expect(own().map((pit) => pit.disabled)).toEqual([true, false, false, false, false, false]);

    TestBed.resetTestingModule();
    const other = await render(view(), { activeSeats: [1] });
    expect(other.own().every((pit) => pit.disabled)).toBe(true);
  });

  it('speelt een nieuwe zet steen voor steen af en blokkeert zolang de invoer', async () => {
    const { set, fixture, counts, own, message } = await render(view());
    vi.useFakeTimers();
    set('events', [{ seq: 1, type: 'started' }, SOWN]);
    set('view', view({ board: AFTER, lastMove: { ...LAST, again: true } }));
    fixture.detectChanges();
    const mine = (): number[] => counts('.pit--own .pit__count');

    expect(mine()).toEqual([4, 4, 4, 4, 4, 4]);
    expect(message()).toBe('Jij zaait kuiltje 1.');
    expect(own().every((pit) => pit.disabled)).toBe(true);

    await vi.advanceTimersByTimeAsync(500 + 10);
    fixture.detectChanges();
    expect(mine()).toEqual([0, 5, 4, 4, 4, 4]);

    await vi.advanceTimersByTimeAsync(5000);
    fixture.detectChanges();
    expect(mine()).toEqual([0, 5, 5, 5, 5, 4]);
    expect(own()[1].disabled).toBe(false);
    expect(message()).toBe('Jij zaaide kuiltje 1. Je bent nog een keer.');
  });

  it('speelt meerdere zetten na elkaar af, ook als er tijdens het afspelen een bij komt', async () => {
    const { set, fixture, message, own } = await render(view());
    vi.useFakeTimers();
    const events = [{ seq: 1, type: 'started' }, SOWN, { ...SOWN, seq: 3, seat: 1, pit: 2 }];
    set('events', events);
    fixture.detectChanges();
    expect(message()).toBe('Jij zaait kuiltje 1.');

    await vi.advanceTimersByTimeAsync(500);
    set('events', [...events, { ...SOWN, seq: 4, seat: 1, pit: 4 }]);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(2000);
    fixture.detectChanges();
    expect(message()).toBe('Anna zaait kuiltje 3.');

    await vi.advanceTimersByTimeAsync(2300);
    fixture.detectChanges();
    expect(message()).toBe('Anna zaait kuiltje 5.');
    expect(own().every((pit) => pit.disabled)).toBe(true);

    await vi.advanceTimersByTimeAsync(3000);
    fixture.detectChanges();
    expect(own()[0].disabled).toBe(false);
  });

  it('toont bij minder beweging een zet in een keer', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    try {
      const { set, fixture, counts } = await render(view());
      vi.useFakeTimers();
      set('events', [{ seq: 1, type: 'started' }, SOWN]);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(510);
      fixture.detectChanges();
      expect(counts('.pit--own .pit__count')).toEqual([0, 5, 5, 5, 5, 4]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('stopt met afspelen als de speler weggaat', async () => {
    const { set, fixture } = await render(view());
    vi.useFakeTimers();
    set('events', [{ seq: 1, type: 'started' }, SOWN]);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(600);
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(5000);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('laat de openingszetten van de ander wel zien', async () => {
    const { message } = await render(view({ board: AFTER }), {
      events: [
        { seq: 1, type: 'started' },
        { ...SOWN, seat: 1 },
      ],
    });

    expect(message()).toBe('Anna zaait kuiltje 1.');
  });

  it('speelt de geschiedenis niet af als je midden in een spel binnenkomt', async () => {
    const { counts, message } = await render(
      view({ board: AFTER, lastMove: { ...LAST, seat: 1, captured: 5 } }),
      { events: [SOWN, { ...SOWN, seq: 3 }] },
    );

    expect(counts('.pit--own .pit__count')).toEqual([0, 5, 5, 5, 5, 4]);
    expect(message()).toBe('Anna zaaide kuiltje 1. Anna pakte 5 stenen.');
  });

  it('legt slaan alleen uit als het aan staat, ook in het Engels', async () => {
    const on = await render(view(), { lang: 'en' });
    expect(on.el.querySelector('.mancala__help')?.textContent).toContain('capture');

    TestBed.resetTestingModule();
    const off = await render(view({ capture: false }), { lang: 'en' });
    expect(off.el.querySelector('.mancala__help')?.textContent).not.toContain('capture');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined, { events: [] })).own()).toHaveLength(0);
  });
});
