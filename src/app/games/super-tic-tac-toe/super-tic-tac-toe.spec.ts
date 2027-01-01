import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { SuperTicTacToe, SuperTicTacToeView } from './super-tic-tac-toe';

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

const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8];

function view(overrides: Partial<SuperTicTacToeView> = {}): SuperTicTacToeView {
  return {
    boards: ALL.map(() => ALL.map(() => null)),
    boardResults: ALL.map(() => null),
    allowedBoards: ALL,
    marks: { '0': 'X', '1': 'O' },
    yourMark: 'X',
    turnSeat: 0,
    winnerSeat: null,
    line: null,
    tie: 'draw',
    lastMove: null,
    ...overrides,
  };
}

async function render(state: SuperTicTacToeView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: inputs['compact'] ?? false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(SuperTicTacToe);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', [seat(0, 'Percy'), seat(1, 'Anna')]);
  set('mySeatNo', 0);
  set('activeSeats', inputs['activeSeats'] ?? [0]);
  set('result', inputs['result'] ?? null);
  set('disabled', inputs['disabled'] ?? false);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return {
    el,
    set,
    submit,
    stable: () => fixture.whenStable(),
    playable: () => [...el.querySelectorAll<HTMLButtonElement>('button.cell:not(:disabled)')],
    click: async (label: string): Promise<void> => {
      el.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click();
      await fixture.whenStable();
    },
    message: () => el.querySelector('.sttt__message')?.textContent?.trim(),
  };
}

describe('SuperTicTacToe', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('groot scherm', () => {
    it('laat bij een vrije keuze in alle 81 vakjes spelen', async () => {
      const { playable, click, submit, message } = await render(view());

      expect(playable()).toHaveLength(81);
      expect(message()).toBe('Kies zelf een open bord.');
      await click('Bord 5, vakje 3: leeg');
      expect(submit).toHaveBeenCalledWith({ type: 'place', board: 4, cell: 2 });
    });

    it('laat alleen in het verplichte bord spelen, en niet op een bezet vakje', async () => {
      const boards = view().boards.map((cells, i) =>
        i === 3 ? ['O' as const, ...cells.slice(1)] : cells,
      );
      const { playable, el, message } = await render(
        view({ boards, allowedBoards: [3], lastMove: { seat: 1, board: 3, cell: 0 } }),
      );

      expect(playable()).toHaveLength(8);
      expect(el.querySelectorAll('.small--allowed')).toHaveLength(1);
      expect(message()).toBe('Anna speelde in bord 4, vakje 1. Speel in bord 4.');
    });

    it('toont een gewonnen bord met een groot teken en zonder knoppen', async () => {
      const { el, playable } = await render(
        view({
          boards: ALL.map((b) => ALL.map((c) => (b === 2 && c % 8 === 0 ? 'X' : null))),
          boardResults: ['X', 'draw', ...ALL.slice(2).map(() => null)],
          allowedBoards: ALL.slice(2),
        }),
      );

      expect(el.querySelectorAll('.small__winner')).toHaveLength(1);
      expect(playable()).toHaveLength(61);
      const labels = [...el.querySelectorAll('.small')].map((b) => b.getAttribute('aria-label'));
      expect(labels.slice(0, 3)).toEqual([
        'Bord 1: gewonnen door X',
        'Bord 2: vol, geen winnaar',
        'Bord 3: open. Vakjes met X: 1, 9. Vakjes met O: geen.',
      ]);
    });

    it('staat niets toe buiten je beurt of terwijl er een zet onderweg is', async () => {
      const other = await render(view(), { activeSeats: [1] });
      expect(other.playable()).toHaveLength(0);
      expect(other.message()).toBe('');

      TestBed.resetTestingModule();
      expect((await render(view(), { disabled: true })).playable()).toHaveLength(0);
    });
  });

  describe('klein scherm', () => {
    it('vergroot het verplichte bord meteen', async () => {
      const { el, playable, click, submit, message } = await render(view({ allowedBoards: [6] }), {
        compact: true,
      });

      expect(el.querySelector('.small--zoomed')?.getAttribute('aria-label')).toBe(
        'Bord 7, vergroot',
      );
      expect(el.querySelector('.small--next')).toBeNull();
      expect(playable()).toHaveLength(9);
      await click('Bord 7, vakje 1: leeg');
      await click('Bord 7, vakje 9: leeg');
      expect(submit).not.toHaveBeenCalled();
      expect(message()).toBe('Vakje 9 gekozen. Tik nog een keer om te plaatsen.');
      expect(el.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
      // Vakje 9 stuurt de ander naar bord 9.
      expect(el.querySelectorAll('.small')[8].classList).toContain('small--next');

      await click('Bord 7, vakje 9: leeg');
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit).toHaveBeenCalledWith({ type: 'place', board: 6, cell: 8 });
    });

    it('laat bij een vrije keuze eerst een bord kiezen, en onthoudt dat tijdens het pollen', async () => {
      const { el, playable, click, set, stable, message } = await render(view(), {
        compact: true,
      });
      expect(playable()).toHaveLength(0);
      expect(message()).toBe('Tik een bord aan om erin te spelen.');

      await click('Kies bord 2');
      expect(playable()).toHaveLength(9);

      set('view', view());
      await stable();
      expect(playable()).toHaveLength(9);

      await click('Kies bord 3');
      expect(el.querySelector('.small--zoomed')?.getAttribute('aria-label')).toBe(
        'Bord 3, vergroot',
      );
    });

    it('wijst geen volgend bord aan als het eigen bord met de zet klaar is', async () => {
      const boards = view().boards.map((cells, b) =>
        b === 2 ? cells.map((_, c) => (c < 2 ? ('X' as const) : null)) : cells,
      );
      const { el, click } = await render(view({ boards, allowedBoards: [2] }), { compact: true });

      await click('Bord 3, vakje 4: leeg');
      expect(el.querySelectorAll('.small')[3].classList).toContain('small--next');
      await click('Bord 3, vakje 3: leeg');
      expect(el.querySelector('.small--next')).toBeNull();
    });

    it('vraagt de ander niet om een bord te kiezen', async () => {
      const { el, message } = await render(view({ turnSeat: 1 }), {
        compact: true,
        activeSeats: [1],
      });

      expect(message()).toBe('');
      expect(el.querySelector('.small__choose')).toBeNull();
    });

    it('haalt de vergroting weg na afloop', async () => {
      const { el } = await render(view({ allowedBoards: [], turnSeat: null, winnerSeat: 0 }), {
        compact: true,
        activeSeats: [],
        disabled: true,
        result: { winners: [0] },
      });

      expect(el.querySelector('.small--zoomed')).toBeNull();
      expect(el.querySelector('.grid')?.hasAttribute('data-column')).toBe(false);
    });
  });

  it('houdt de focus bij het bord na een zet', async () => {
    const { el, click } = await render(view());
    document.body.append(el);
    try {
      await click('Bord 1, vakje 1: leeg');
      expect(document.activeElement).toBe(el.querySelector('.grid'));
    } finally {
      el.remove();
    }
  });

  it('legt de gekozen regel voor een onbeslist spel uit, ook in het Engels', async () => {
    const { el } = await render(view({ tie: 'most-boards' }), { lang: 'en' });

    expect(el.querySelector('.sttt__help')?.textContent).toContain('most small boards');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined)).playable()).toHaveLength(0);
  });
});
