import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { boardSquares, parseBoard, squarePosition } from '../chess/chess.models';
import { Vechtschaak, VechtschaakView } from './vechtschaak';

const seats: SeatView[] = ['Percy', 'Anna'].map((name, seatNo) => ({
  seatNo,
  kind: 'human',
  name,
  isCreator: seatNo === 0,
  isPromoted: false,
  botLevel: null,
  isAway: false,
  isReady: true,
}));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

function view(overrides: Partial<VechtschaakView> = {}): VechtschaakView {
  return {
    settings: { color: 'random', fights: 'full' },
    white: 0,
    black: 1,
    board: START,
    turnSeat: 0,
    check: false,
    legal: { e2: ['e3', 'e4'], g1: ['f3', 'h3'] },
    moves: [],
    captured: [[], []],
    offerSeat: null,
    canOffer: false,
    end: null,
    ...overrides,
  };
}

const moved = (seq: number, overrides: object) => ({
  seq,
  type: 'moved',
  seat: 0,
  enPassant: false,
  piece: 'p',
  from: 'e2',
  to: 'e4',
  captured: null,
  promotion: null,
  check: false,
  ...overrides,
});

async function render(state: VechtschaakView, active = [0], lang: 'nl' | 'en' = 'nl') {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang(lang);
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Vechtschaak);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', seats);
  set('mySeatNo', 0);
  set('activeSeats', active);
  set('events', [moved(1, {})]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const square = (name: string) => el.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
  const label = (name: string) => square(name).textContent.trim();
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('.actions button, .promotion button, .skip')].find(
      (b) => b.textContent.trim() === text,
    );
  const click = async (node: HTMLElement) => {
    node.click();
    await fixture.whenStable();
  };
  const message = () => el.querySelector('.message')!.textContent;
  return { fixture, el, set, submit, square, label, button, click, message };
}

describe('chess.models', () => {
  it('leest de stand en draait het bord voor zwart', () => {
    const pieces = parseBoard('4k3/8/8/8/8/8/P7/4K2R');
    expect(pieces.map((p) => p.square + p.color + p.kind)).toEqual([
      'e8bk',
      'a2wp',
      'e1wk',
      'h1wr',
    ]);
    expect(boardSquares('w')[0]).toBe('a8');
    expect(boardSquares('b')[0]).toBe('h1');
    expect(squarePosition('a1', 'w')).toEqual({ column: 0, row: 7 });
    expect(squarePosition('a1', 'b')).toEqual({ column: 7, row: 0 });
  });
});

describe('Vechtschaak', () => {
  afterEach(() => vi.useRealTimers());

  it('kiest een stuk en doet een zet', async () => {
    const { click, square, label, submit, message } = await render(view());
    expect(message()).toBe('Jij bent aan zet');
    expect(label('e2')).toBe('e2, pion wit');
    await click(square('e7'));
    expect(square('e7').getAttribute('aria-pressed')).toBeNull();
    await click(square('e2'));
    expect(square('e2').getAttribute('aria-pressed')).toBe('true');
    expect(label('e4')).toBe('e4, leeg, mogelijke zet');
    await click(square('e4'));
    expect(submit).toHaveBeenCalledWith({ type: 'move', from: 'e2', to: 'e4' });
  });

  it('sleept een stuk naar een veld, en negeert slepen dat nergens heen gaat', async () => {
    const { square, submit, fixture, el } = await render(view());
    // jsdom kent deze functie niet.
    let under = 'e5';
    Object.assign(document, { elementFromPoint: () => square(under) });
    const pointer = (type: string, on: string, clientY: number) =>
      square(on).dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 0, clientY }),
      );
    const drag = async () => {
      pointer('pointerdown', 'e2', 0);
      pointer('pointermove', 'e2', -60);
      await fixture.whenStable();
      expect(el.querySelectorAll('.piece--held')).toHaveLength(1);
      pointer('pointerup', 'e2', -60);
      await fixture.whenStable();
    };
    await drag();
    expect(submit).not.toHaveBeenCalled();
    under = 'e4';
    await drag();
    expect(submit).toHaveBeenCalledWith({ type: 'move', from: 'e2', to: 'e4' });
  });

  it('wisselt van stuk en laat de keuze staan bij een poll', async () => {
    const { click, square, label, set, fixture, submit } = await render(view());
    await click(square('e2'));
    await click(square('g1'));
    set('view', view());
    await fixture.whenStable();
    expect(label('f3')).toContain('mogelijke zet');
    expect(label('e4')).toBe('e4, leeg');
    await click(square('g1'));
    expect(label('f3')).toBe('f3, leeg');
    expect(submit).not.toHaveBeenCalled();
  });

  it('vraagt bij een promotie welk stuk het wordt', async () => {
    const { click, square, label, button, submit, message } = await render(
      view({ board: '7k/P7/8/8/8/8/8/K7', legal: { a7: ['a8'] } }),
    );
    await click(square('a7'));
    await click(square('a8'));
    expect(submit).not.toHaveBeenCalled();
    expect(message()).toBe('Kies een nieuw stuk');
    await click(button('Terug')!);
    expect(button('paard')).toBeUndefined();
    expect(label('a8')).toContain('mogelijke zet');
    await click(square('a8'));
    await click(button('paard')!);
    expect(submit).toHaveBeenCalledWith({ type: 'move', from: 'a7', to: 'a8', promotion: 'n' });
  });

  it('zet het bord voor zwart andersom en laat schaak zien', async () => {
    const { el, label } = await render(
      view({
        white: 1,
        black: 0,
        board: '4k3/8/8/8/8/8/8/4RK2',
        check: true,
        moves: [{ piece: 'r', from: 'a1', to: 'e1', captured: null, promotion: null, check: true }],
      }),
    );
    expect(el.querySelector('[data-square]')!.getAttribute('data-square')).toBe('h1');
    expect(label('e8')).toBe('e8, koning zwart, schaak');
    expect(el.querySelector('.message')!.textContent).toBe('Je staat schaak');
    expect(el.querySelector('.player--mine .player__name')!.textContent).toBe('Percy');
  });

  it('loopt met de pijltjes over het bord', async () => {
    const { square } = await render(view());
    const press = (from: string, key: string) =>
      square(from).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    square('e2').focus();
    press('e2', 'ArrowUp');
    expect(document.activeElement).toBe(square('e3'));
    press('e3', 'ArrowRight');
    expect(document.activeElement).toBe(square('f3'));
    square('h1').focus();
    press('h1', 'ArrowRight');
    press('h1', 'ArrowDown');
    expect(document.activeElement).toBe(square('h1'));
  });

  it('beantwoordt een remisevoorstel en geeft pas op na bevestigen', async () => {
    const { button, click, submit, set, fixture, message } = await render(
      view({ offerSeat: 1, turnSeat: 0, legal: {} }),
    );
    expect(message()).toBe('Anna stelt remise voor');
    await click(button('Doorspelen')!);
    expect(submit).toHaveBeenCalledWith({ type: 'answerDraw', yes: false });
    set('view', view({ canOffer: true }));
    await fixture.whenStable();
    await click(button('Remise')!);
    expect(submit).toHaveBeenLastCalledWith({ type: 'offerDraw' });
    submit.mockClear();
    await click(button('Opgeven')!);
    expect(submit).not.toHaveBeenCalled();
    await click(button('Ja, ik geef op')!);
    expect(submit).toHaveBeenCalledWith({ type: 'resign' });
  });

  it('kan ook opgeven als de ander aan zet is', async () => {
    const { button, click, submit } = await render(view({ turnSeat: 1, legal: {} }), [1]);
    expect(button('Remise')!.disabled).toBe(true);
    await click(button('Opgeven')!);
    await click(button('Ja, ik geef op')!);
    expect(submit).toHaveBeenCalledWith({ type: 'resign' });
  });

  it('laat ook opgeven bij een remisevoorstel, met de focus op de bevestiging', async () => {
    const { button, click, submit, message, set, fixture } = await render(
      view({ offerSeat: 1, legal: {} }),
    );
    await click(button('Opgeven')!);
    expect(message()).toBe('Wil je opgeven?');
    expect(document.activeElement).toBe(button('Ja, ik geef op'));
    await click(button('Doorspelen')!);
    expect(document.activeElement).toBe(button('Opgeven'));
    await click(button('Opgeven')!);
    set('view', view({ legal: {}, turnSeat: null, end: { reason: 'resigned', winner: 0 } }));
    await fixture.whenStable();
    expect(button('Ja, ik geef op')).toBeUndefined();
    expect(submit).not.toHaveBeenCalled();
  });

  it('speelt een zet die tijdens een gevecht binnenkomt daarna af', async () => {
    vi.useFakeTimers();
    const rendered = render(view({ board: '4k3/8/8/3p4/4P3/8/8/4K3' }));
    await vi.advanceTimersByTimeAsync(100);
    const { set, el, message, label } = await rendered;
    const first = moved(2, { from: 'e4', to: 'd5', captured: 'p' });
    set('view', view({ board: '4k3/8/8/3P4/8/8/8/4K3', turnSeat: 1, legal: {} }));
    set('events', [first]);
    await vi.advanceTimersByTimeAsync(500);
    set('view', view({ board: '8/4k3/8/3P4/8/8/8/4K3' }));
    set('events', [first, moved(3, { seat: 1, piece: 'k', from: 'e8', to: 'e7' })]);
    await vi.advanceTimersByTimeAsync(300);
    expect(el.querySelector('dg-fight')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(2500);
    expect(message()).toBe('Anna: koning naar e7');
    await vi.advanceTimersByTimeAsync(2000);
    expect(label('e7')).toBe('e7, koning zwart');
    expect(message()).toBe('Jij bent aan zet');
  });

  it('toont bij een slag een gevecht dat over te slaan is', async () => {
    vi.useFakeTimers();
    const before = view({ board: '4k3/8/8/3p4/4P3/8/8/4K3' });
    const rendered = render(before);
    await vi.advanceTimersByTimeAsync(100);
    const { set, el, button, message } = await rendered;
    set(
      'view',
      view({ board: '4k3/8/8/3P4/8/8/8/4K3', turnSeat: 1, legal: {}, captured: [['p'], []] }),
    );
    set('activeSeats', [1]);
    set('events', [moved(1, {}), moved(2, { from: 'e4', to: 'd5', captured: 'p' })]);
    await vi.advanceTimersByTimeAsync(300);
    expect(el.querySelector('dg-fight .attack--p')).not.toBeNull();
    expect(message()).toBe('Percy: pion slaat pion op d5');
    expect(el.querySelectorAll('.piece')).toHaveLength(4);
    button('Overslaan')!.click();
    await vi.advanceTimersByTimeAsync(50);
    expect(el.querySelector('dg-fight')).toBeNull();
    expect(el.querySelectorAll('.piece')).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(3000);
    expect(message()).toBe('Anna is aan de beurt');
    expect(el.querySelectorAll('.player--mine .player__captured dg-chess-piece')).toHaveLength(1);
  });

  it('haalt en passant de goede pion weg en zet bij de rokade ook de toren', async () => {
    vi.useFakeTimers();
    const settings = { color: 'random', fights: 'short' } as const;
    const rendered = render(view({ settings, board: '4k3/8/8/3pP3/8/8/8/4K2R' }));
    await vi.advanceTimersByTimeAsync(100);
    const { set, label } = await rendered;
    set('view', view({ settings, board: '4k3/8/3P4/8/8/8/8/5RK1', turnSeat: 1, legal: {} }));
    set('events', [
      moved(2, { from: 'e5', to: 'd6', captured: 'p', enPassant: true }),
      moved(3, { piece: 'k', from: 'e1', to: 'g1' }),
    ]);
    await vi.advanceTimersByTimeAsync(800);
    expect(label('d5')).toBe('d5, leeg');
    expect(label('d6')).toBe('d6, pion wit');
    await vi.advanceTimersByTimeAsync(500);
    expect(label('f1')).toBe('f1, toren wit');
    expect(label('g1')).toBe('g1, koning wit');
    await vi.advanceTimersByTimeAsync(3000);
  });

  it('meldt het einde en toont de zettenlijst', async () => {
    const { el, message, button, click } = await render(
      view({
        turnSeat: null,
        legal: {},
        end: { reason: 'resigned', winner: 0 },
        moves: [
          { piece: 'p', from: 'e2', to: 'e4', captured: null, promotion: null, check: false },
          { piece: 'p', from: 'd7', to: 'd5', captured: null, promotion: null, check: false },
          { piece: 'q', from: 'd1', to: 'h5', captured: 'p', promotion: null, check: true },
        ],
      }),
      [],
    );
    expect(message()).toBe('Anna geeft op');
    expect(button('Opgeven')).toBeUndefined();
    await click(button('Zetten')!);
    const list = [...el.querySelectorAll('.moves li')].map((li) => li.textContent.trim());
    expect(list).toEqual(['e2-e4  ·  d7-d5', 'dame d1×h5+']);
  });

  it('werkt in het Engels', async () => {
    const { label, message } = await render(view(), [0], 'en');
    expect(label('g1')).toBe('g1, white knight');
    expect(message()).toBe('Your move');
  });
});
