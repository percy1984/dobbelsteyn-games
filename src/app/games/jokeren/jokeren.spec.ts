import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Jokeren, JokerenView } from './jokeren';
import {
  LaidMeld,
  Meld,
  addTo,
  canSwap,
  makeMeld,
  pointsOf,
  progressOf,
  sortHand,
  standsFor,
} from './jokeren-rules';

const SEATS: readonly SeatView[] = ['Percy', 'Anna', 'Bram'].map((name, seatNo) => ({
  seatNo,
  kind: 'human',
  name,
  isCreator: seatNo === 0,
  isPromoted: false,
  botLevel: null,
  isAway: false,
  isReady: true,
}));

const meld = (...cards: string[]): Meld => makeMeld(cards)!;
const laid = (id: number, ...cards: string[]): LaidMeld => ({ id, seat: 1, ...meld(...cards) });

function view(overrides: Partial<JokerenView> = {}, opened = false): JokerenView {
  return {
    round: 2,
    phase: 'play',
    settings: {
      opening: 'suit40',
      pile: 'free',
      swap: 'on',
      goOut: 'discard',
      penalty: 'points',
      double: 'off',
      end: 'rounds5',
    },
    requirement: 'suit40',
    turnSeat: 0,
    stock: 50,
    pile: { top: 'C9', count: 3 },
    players: [0, 1, 2].map((seat) => ({
      seat,
      cards: 5,
      opened: seat === 0 && opened,
      total: seat * 10,
    })),
    melds: [],
    hand: ['HT', 'HJ', 'HQ', 'HK', 'S5', 'C5', 'D5', 'C2'],
    mayTake: false,
    taken: null,
    ...overrides,
  };
}

async function render(state: JokerenView, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang('nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Jokeren);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', SEATS);
  set('mySeatNo', 0);
  set('activeSeats', inputs['activeSeats'] ?? [state.turnSeat]);
  set('events', [{ seq: 1, type: 'dealt', round: 2, starter: 0, top: 'C9' }]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(text),
    );
  return {
    el,
    set,
    submit,
    fixture,
    button,
    message: () => el.querySelector('.message')?.textContent?.trim(),
    need: () => el.querySelector('.need')?.textContent?.trim(),
    press: async (text: string) => {
      button(text)!.click();
      await fixture.whenStable();
    },
    tap: async (...cards: string[]) => {
      for (const card of cards) {
        el.querySelector<HTMLButtonElement>(
          `.hand [data-card="${card}"]:not([aria-pressed="true"])`,
        )!.click();
        await fixture.whenStable();
      }
    },
  };
}

describe('de regels van Jokeren', () => {
  it('kent setjes en straatjes, met jokers op hun plek', () => {
    expect(meld('S7', 'H7', 'D7').type).toBe('set');
    expect(makeMeld(['S7', 'S7', 'D7'])).toBeNull();
    expect(makeMeld(['S7', 'H7', 'XX', 'XX'])).toBeNull();
    expect(meld('H7', 'XX', 'H5').cards).toEqual(['H5', 'XX', 'H7']);
    expect(standsFor(meld('H7', 'XX', 'H5'), 1)).toBe('H6');
    expect(meld('HA', 'HK', 'XX').cards).toEqual(['XX', 'HK', 'HA']);
    expect(meld('HA', 'H2', 'H3').start).toBe(1);
    expect(makeMeld(['HK', 'HA', 'H2'])).toBeNull();
    expect(makeMeld(['H5', 'S6', 'H7'])).toBeNull();
  });

  it('legt aan en ruilt', () => {
    const run = meld('H5', 'XX', 'H7');
    expect(addTo(run, ['H8'])?.cards).toEqual(['H5', 'XX', 'H7', 'H8']);
    expect(addTo(run, ['H6'])).toBeNull();
    expect(canSwap(run, 'H6')).toBe(true);
    expect(canSwap(run, 'H8')).toBe(false);
    expect(canSwap(meld('S5', 'H5', 'XX'), 'D5')).toBe(true);
    expect(canSwap(meld('S5', 'H5', 'XX'), 'H5')).toBe(false);
  });

  it('telt 40 punten alleen in één kleur', () => {
    expect(pointsOf(meld('HT', 'XX', 'HQ', 'HK'))).toBe(40);
    const mixed = [meld('HT', 'HJ', 'HQ'), meld('ST', 'SJ', 'SQ')];
    expect(progressOf('suit40', mixed, 3)).toEqual({ have: 30, need: 40, enough: false });
    expect(progressOf('any40', mixed, 3).enough).toBe(true);
    expect(progressOf('suit40', [mixed[0], meld('H5', 'H6', 'H7')], 3).enough).toBe(true);
    expect(progressOf('run4', mixed, 3).enough).toBe(false);
    expect(progressOf('all', mixed, 1).enough).toBe(true);
  });

  it('sorteert op kleur of op waarde', () => {
    expect(sortHand(['XX', 'H5', 'S9', 'C5'], 'suit')).toEqual(['S9', 'H5', 'C5', 'XX']);
    expect(sortHand(['XX', 'S9', 'C5', 'H5'], 'rank')).toEqual(['H5', 'C5', 'S9', 'XX']);
  });
});

describe('Jokeren', () => {
  it('pakt van de stok of de stapel', async () => {
    const { press, submit, button, set, fixture, message } = await render(
      view({ phase: 'draw', mayTake: true }),
    );
    await press('Pak van de stok');
    expect(submit).toHaveBeenLastCalledWith({ type: 'draw' });
    await press('Pak van de stapel');
    expect(submit).toHaveBeenLastCalledWith({ type: 'takePile' });
    set('view', view({ phase: 'draw', mayTake: false }));
    await fixture.whenStable();
    expect(button('Pak van de stapel')!.disabled).toBe(true);
    expect(message()).toContain('van de stok.');
  });

  it('legt klaar tot er 40 punten in één kleur zijn, en legt dan alles in een zet neer', async () => {
    const { tap, press, submit, button, need, el, message } = await render(view());
    await tap('S5', 'C5', 'D5');
    expect(need()).toContain('(0/40)');
    await press('Klaarleggen');
    expect(submit).not.toHaveBeenCalled();
    expect(el.querySelectorAll('.meld--staged').length).toBe(1);

    await tap('HT', 'HJ', 'HQ', 'HK');
    expect(need()).toContain('(40/40)');
    expect(message()).toBe('Genoeg! Leg ze neer.');
    await press('Neerleggen');
    expect(submit).toHaveBeenCalledWith({
      type: 'meld',
      groups: [
        ['S5', 'D5', 'C5'].sort((a, b) => 'SHCD'.indexOf(a[0]) - 'SHCD'.indexOf(b[0])),
        ['HT', 'HJ', 'HQ', 'HK'],
      ],
    });
    expect(button('Terug')).toBeDefined();
  });

  it('legt aan bij een ander en ruilt een joker', async () => {
    const { tap, submit, el, message, fixture } = await render(
      view({ hand: ['H6', 'H8', 'C2'], melds: [laid(0, 'H5', 'XX', 'H7')] }, true),
    );
    const target = () => el.querySelector<HTMLButtonElement>('.meld')!;
    expect(target().disabled).toBe(true);
    expect(target().textContent).toContain('harten 5 tot en met 7 (jokers: 1)');
    await tap('H8');
    expect(message()).toContain('oplichtende combinatie');
    target().click();
    expect(submit).toHaveBeenLastCalledWith({ type: 'add', meld: 0, cards: ['H8'] });
    el.querySelector<HTMLButtonElement>('.hand [aria-pressed="true"]')!.click();
    await fixture.whenStable();
    await tap('H6');
    expect(target().textContent).toContain('Ruil joker');
    target().click();
    expect(submit).toHaveBeenLastCalledWith({ type: 'swap', meld: 0, card: 'H6' });
  });

  it('wijst niets aan zolang je zelf nog niet op tafel ligt', async () => {
    const { tap, el } = await render(
      view({ hand: ['H6', 'H8', 'C2'], melds: [laid(0, 'H5', 'XX', 'H7')] }),
    );
    await tap('H8');
    expect(el.querySelector<HTMLButtonElement>('.meld')!.disabled).toBe(true);
  });

  it('gooit weg, maar niet de kaart die je net van de stapel pakte', async () => {
    const { tap, press, submit, button, message } = await render(view({ taken: 'C2' }));
    await tap('C2');
    expect(button('Weggooien')!.disabled).toBe(true);
    expect(message()).toContain('net van de stapel');
    await press('klaveren 2');
    await tap('S5');
    await press('Weggooien');
    expect(submit).toHaveBeenCalledWith({ type: 'discard', card: 'S5' });
  });

  it('houdt een kaart over om mee uit te gaan, tenzij alles neerleggen mag', async () => {
    const hand = ['S5', 'C5', 'D5'];
    const { tap, button, message, set, fixture } = await render(view({ hand }, true));
    await tap(...hand);
    expect(button('Neerleggen')!.disabled).toBe(true);
    expect(message()).toContain('Houd één kaart over');
    const free = view({ hand }, true);
    set('view', { ...free, settings: { ...free.settings, goOut: 'free' } });
    await fixture.whenStable();
    expect(button('Neerleggen')!.disabled).toBe(false);
  });

  it('speelt de zet van een ander na en vertelt wat er gebeurde', async () => {
    const { set, el, fixture } = await render(view({ turnSeat: 1 }), { activeSeats: [1] });
    vi.useFakeTimers();
    try {
      const run = laid(0, 'D9', 'DT', 'DJ', 'DQ');
      set('view', view({ melds: [run] }));
      set('activeSeats', [0]);
      set('events', [
        { seq: 1, type: 'dealt', round: 2, starter: 0, top: 'C9' },
        { seq: 2, type: 'melded', seat: 1, melds: [run] },
      ]);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(50);
      fixture.detectChanges();
      expect(el.querySelector('.act')?.textContent).toContain(
        'Anna legt neer: ruiten 9 tot en met vrouw.',
      );
      expect(el.querySelectorAll('.meld').length).toBe(1);
      await vi.advanceTimersByTimeAsync(5000);
      fixture.detectChanges();
      expect(el.querySelector('.act')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('toont na afloop de strafpunten, laagste eerst', async () => {
    const { el, set, fixture, message } = await render(view({ phase: 'over', turnSeat: null }), {
      activeSeats: [],
    });
    set('events', [
      {
        seq: 1,
        type: 'roundEnded',
        round: 2,
        out: 1,
        double: true,
        scores: [
          { seat: 0, round: 40, total: 60, cards: ['SA', 'XX'] },
          { seat: 1, round: 0, total: 10, cards: [] },
          { seat: 2, round: 12, total: 32, cards: ['H2', 'HT'] },
        ],
      },
    ]);
    await fixture.whenStable();
    expect(el.querySelector('tbody tr')?.textContent).toContain('Anna');
    expect(message()).toContain('dubbele strafpunten');

    // Ook na de laatste ronde kun je terug naar ieders kaarten.
    const toggle = () => el.querySelector<HTMLButtonElement>('dg-round-nav .button')!;
    expect(el.querySelectorAll('dg-round-nav .button')).toHaveLength(1);
    toggle().click();
    await fixture.whenStable();
    expect(el.querySelector('tbody')).toBeNull();
    expect(el.querySelector('.hand--out .name')?.textContent).toBe('Anna');
    expect(el.querySelectorAll('.strip .slot')).toHaveLength(4);
    toggle().click();
    await fixture.whenStable();
    expect(el.querySelector('tbody')).not.toBeNull();
  });
});
