import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Track } from './live-board';
import { LiveChessView, SchakenZonderBeurten } from './schaken-zonder-beurten';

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

const piece = (
  id: number,
  color: 'w' | 'b',
  kind: Track['kind'],
  square: string,
  overrides: Partial<Track> = {},
): Track => ({
  id,
  color,
  kind,
  square,
  moved: false,
  frames: [],
  readyFrom: 0,
  readyAt: 0,
  goneAt: null,
  queenAt: null,
  ...overrides,
});

function view(overrides: Partial<LiveChessView> = {}): LiveChessView {
  return {
    speed: { step: 1000, jump: 2000, rest: 3000, quiet: 120_000 },
    white: 0,
    black: 1,
    clock: { time: 10_000, running: true, resumeIn: null, waitFor: null },
    pieces: [
      piece(1, 'w', 'r', 'a1'),
      piece(2, 'w', 'p', 'a2'),
      piece(3, 'w', 'n', 'b1', { readyFrom: 9000, readyAt: 12_000 }),
      piece(4, 'b', 'r', 'a8'),
    ],
    captured: [['p'], []],
    drawAt: 100_000,
    end: null,
    ...overrides,
  };
}

async function render(state: LiveChessView) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang('nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(SchakenZonderBeurten);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', seats);
  set('mySeatNo', 0);
  set('events', [{ seq: 1, type: 'captured', seat: 1, piece: 'r', captured: 'p', square: 'c3' }]);
  set('submit', submit);
  const wait = (ms = 100) => vi.advanceTimersByTimeAsync(ms);
  await wait();
  const el = fixture.nativeElement as HTMLElement;
  const square = (name: string) => el.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
  const label = (name: string) => square(name).textContent.trim();
  const click = async (name: string, shiftKey = false) => {
    square(name).dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey }));
    await wait(20);
  };
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('.actions button')].find(
      (b) => b.textContent.trim() === text,
    );
  const message = () => el.querySelector('.message')!.textContent;
  const drawn = (id: number) => el.querySelector<HTMLElement>(`[data-piece="${id}"]`)!;
  return { set, submit, wait, el, square, label, click, button, message, drawn };
}

describe('SchakenZonderBeurten', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('geeft een stuk opdracht, ook als er nog een antwoord onderweg is', async () => {
    const { click, submit, label, set, message, square } = await render(view());
    expect(message()).toBe('Kies een stuk, de klok loopt');
    submit.mockReturnValue(new Promise(() => undefined));
    await click('a2');
    expect(message()).toBe('Kies waar het heen gaat');
    expect(label('a4')).toBe('a4, leeg, mogelijke zet');
    await click('a4');
    expect(submit).toHaveBeenCalledWith({ type: 'order', piece: 2, to: 'a4' });
    expect(square('a4').classList).toContain('square--pending');
    set('disabled', true);
    await click('a1');
    await click('b1');
    await click('a1');
    await click('h1');
    expect(submit).toHaveBeenLastCalledWith({ type: 'order', piece: 1, to: 'h1' });
  });

  it('kiest bij een tik op een eigen stuk dat stuk, en stuurt er met shift naartoe', async () => {
    const { click, submit, square } = await render(view());
    await click('a1');
    await click('a2');
    expect(submit).not.toHaveBeenCalled();
    expect(square('a2').getAttribute('aria-pressed')).toBe('true');
    await click('a1');
    await click('a2', true);
    expect(submit).toHaveBeenCalledWith({ type: 'order', piece: 1, to: 'a2' });
  });

  it('stuurt een stuk in zijn wachttijd niet weg', async () => {
    const { click, submit, label, message, wait } = await render(view());
    expect(label('b1')).toBe('b1, paard wit, wacht nog');
    await click('b1');
    await click('c3');
    expect(submit).not.toHaveBeenCalled();
    expect(message()).toBe('Dit stuk moet nog even wachten');
    await wait(2000);
    expect(label('b1')).toBe('b1, paard wit');
    await click('c3');
    expect(submit).toHaveBeenCalledWith({ type: 'order', piece: 3, to: 'c3' });
  });

  it('schuift een stuk mee met de klok en haalt een geslagen stuk weg', async () => {
    const { drawn, label, wait } = await render(
      view({
        pieces: [
          piece(1, 'w', 'r', 'a1', {
            frames: [
              [10_000, 0, 0],
              [14_000, 0, 4],
            ],
            readyFrom: 14_000,
            readyAt: 17_000,
          }),
          piece(4, 'b', 'r', 'a5', { goneAt: 13_500 }),
        ],
      }),
    );
    await wait(1900);
    const row = Number(drawn(1).style.translate.split(' ')[1].replace('%', ''));
    expect(row).toBeGreaterThan(480);
    expect(row).toBeLessThan(520);
    expect(label('a3')).toBe('a3, toren wit, onderweg');
    expect(drawn(4).classList).not.toContain('piece--gone');
    await wait(3500);
    expect(drawn(4).classList).toContain('piece--gone');
    expect(label('a5')).toBe('a5, toren wit, wacht nog');
    expect(drawn(1).classList).toContain('piece--resting');
  });

  it('telt af, wacht op wie weg is en laat de klok dan stilstaan', async () => {
    const paused = { time: 10_000, running: false, resumeIn: null, waitFor: 1 };
    const { set, message, el, wait, label, click, submit } = await render(view({ clock: paused }));
    expect(message()).toBe('Wachten op Anna: de klok staat stil');
    await wait(9000);
    expect(label('b1')).toBe('b1, paard wit, wacht nog');
    set('view', view({ clock: { ...paused, waitFor: null, resumeIn: 3000 } }));
    await wait();
    expect(el.querySelector('.countdown')!.textContent).toBe('3');
    expect(message()).toBe('Zo begint het');
    await click('a2');
    await click('a4');
    expect(submit).not.toHaveBeenCalled();
    await wait(3000);
    expect(el.querySelector('.countdown')).toBeNull();
    await click('a4');
    expect(submit).toHaveBeenCalledOnce();
    // De klok loopt vast door, ook zonder nieuw antwoord: na twee seconden is het paard klaar.
    await wait(1700);
    expect(label('b1')).toBe('b1, paard wit, wacht nog');
    await wait(400);
    expect(label('b1')).toBe('b1, paard wit');
  });

  it('meldt nieuwe slagen, de naderende remise en het einde', async () => {
    const { set, message, el, wait, button, click } = await render(view({ drawAt: 30_000 }));
    expect(el.querySelector('.quiet')!.textContent).toBe('Remise over 20 s zonder slag');
    expect(el.querySelector('.player .sr-only')!.textContent).toBe('zwart, geslagen: pion');
    set('events', [
      { seq: 1, type: 'captured', seat: 1, piece: 'r', captured: 'p', square: 'c3' },
      { seq: 2, type: 'captured', seat: 0, piece: 'n', captured: 'q', own: true, square: 'd5' },
    ]);
    await wait();
    expect(message()).toBe('Percy: paard landt op eigen dame op d5');
    const news = () => el.querySelectorAll('.chess > .sr-only')[1].textContent;
    set('view', view({ captured: [['p', 'q'], []] }));
    await wait();
    expect(news()).toBe('Percy: paard landt op eigen dame op d5');
    // Ook met een gekozen stuk hoor je wat de ander doet.
    await click('a1');
    const frames: Track['frames'] = [
      [10_000, 0, 7],
      [13_000, 0, 4],
    ];
    set('view', view({ pieces: [piece(1, 'w', 'r', 'a1'), piece(4, 'b', 'r', 'a8', { frames })] }));
    await wait();
    expect(news()).toBe('Anna: toren vertrekt van a8');
    set('view', view({ end: { reason: 'king', winner: 0 } }));
    await wait();
    expect(message()).toBe('De koning van Anna is geslagen');
    expect(button('Opgeven')).toBeUndefined();
  });

  it('geeft pas op na bevestigen', async () => {
    const { button, submit, wait } = await render(view());
    button('Opgeven')!.click();
    await wait();
    expect(document.activeElement).toBe(button('Ja, ik geef op'));
    button('Ja, ik geef op')!.click();
    await wait();
    expect(submit).toHaveBeenCalledWith({ type: 'resign' });
  });

  it('sleept een stuk naar een veld', async () => {
    const { square, submit, wait } = await render(view());
    // jsdom kent deze functie niet.
    Object.assign(document, { elementFromPoint: () => square('a2') });
    const pointer = (type: string, on: string, pointerId: number) =>
      square(on).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId }));
    pointer('pointerdown', 'a8', 1);
    pointer('pointerdown', 'a1', 2);
    // De eerste vinger laat los: dat mag de toren van de tweede niet meenemen.
    pointer('pointerup', 'a8', 1);
    expect(submit).not.toHaveBeenCalled();
    pointer('pointerup', 'a1', 2);
    await wait();
    expect(submit).toHaveBeenCalledWith({ type: 'order', piece: 1, to: 'a2' });
  });
});
