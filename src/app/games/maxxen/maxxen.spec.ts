import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Maxxen, MaxxenView } from './maxxen';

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

type Player = MaxxenView['players'][number];
const players = (...changes: Partial<Player>[]): Player[] =>
  SEATS.map(({ seatNo }) => ({
    seat: seatNo,
    lives: 6,
    throws: 0,
    score: null,
    playing: true,
    ...changes[seatNo],
  }));

function view(overrides: Partial<MaxxenView> = {}): MaxxenView {
  return {
    round: 1,
    phase: 'throw',
    settings: { lives: '6', mex: 'double' },
    turnSeat: 0,
    limit: 3,
    limitFixed: false,
    tie: false,
    mexes: 0,
    dice: null,
    canStop: false,
    players: players(),
    ...overrides,
  };
}

const START = { seq: 1, type: 'roundStarted', round: 1, starter: 0 };

async function render(state: MaxxenView | undefined, lang: 'nl' | 'en' = 'nl') {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [GamePlayback] });
  TestBed.inject(I18n).setLang(lang);
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Maxxen);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', SEATS);
  set('mySeatNo', 0);
  set('activeSeats', state?.turnSeat === 0 ? [0] : []);
  set('events', [START]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const all = (selector: string) => [...el.querySelectorAll<HTMLButtonElement>(selector)];
  return {
    el,
    all,
    submit,
    fixture,
    text: (selector: string) => all(selector).map((node) => node.textContent?.trim()),
    message: () => el.querySelector('.mex__message')?.textContent?.trim(),
    busy: () => TestBed.inject(GamePlayback).busy(),
    play: (next: MaxxenView, ...events: object[]) => {
      vi.useFakeTimers();
      set('events', [START, ...events.map((event, i) => ({ seq: i + 2, ...event }))]);
      set('view', next);
      fixture.detectChanges();
      fixture.detectChanges();
    },
    advance: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    },
  };
}

describe('Maxxen', () => {
  afterEach(() => vi.useRealTimers());

  it('laat de beginner gooien', async () => {
    const { text, all, submit, message, el } = await render(view());
    expect(message()).toBe('Jij begint. Hoe vaak jij gooit, zo vaak mag de rest.');
    expect(el.querySelector('.mex__meta')?.textContent).toContain('hooguit 3 worpen');
    expect(text('.actions button')).toEqual(['Gooi']);
    all('.actions button')[0].click();

    expect(submit).toHaveBeenCalledWith({ type: 'throw' });
  });

  it('laat na een worp nog eens gooien of stoppen', async () => {
    const { text, all, submit, message } = await render(
      view({ canStop: true, dice: [5, 3], players: players({ score: 53, throws: 1 }) }),
    );
    expect(message()).toBe('Je hebt 53. Worpen over: 2. De laatste worp telt.');
    expect(text('.actions button')).toEqual(['Gooi nog eens', 'Stop op 53']);
    all('.actions button')[1].click();

    expect(submit).toHaveBeenCalledWith({ type: 'stop' });
  });

  it('noemt het aantal worpen, en een beslissing', async () => {
    expect((await render(view({ limit: 2, limitFixed: true }))).message()).toBe(
      'Jouw beurt. Je mag hooguit 2 keer gooien.',
    );
    TestBed.resetTestingModule();
    const tie = await render(view({ tie: true, limit: 1, limitFixed: true }));
    expect(tie.message()).toBe('Gelijk laagst: je gooit een keer.');
    expect(tie.el.querySelector('.mex__meta')?.textContent).toContain('beslissing');
  });

  it('markeert de laagste score zodra er twee zijn, en wie eruit ligt', async () => {
    const { text, all } = await render(
      view({ turnSeat: 2, players: players({ score: 1000 }, { score: 41 }, { lives: 0 }) }),
    );

    expect(text('.player__score')).toEqual(['Mex', '41', '']);
    expect(all('.player--lowest .player__name').map((n) => n.textContent)).toEqual(['Anna']);
    expect(text('.player .sr-only')).toEqual(['levens: 6', 'levens: 6', 'ligt eruit']);
    expect(all('.actions button')).toHaveLength(0);
  });

  it('speelt een ronde af met Mex en levens', async () => {
    const { play, message, advance, busy, el, text } = await render(view());
    play(
      view({ round: 2, turnSeat: 2, players: players({}, {}, { lives: 4 }) }),
      { type: 'thrown', seat: 1, dice: [2, 1], score: 1000, throws: 1, done: true },
      { type: 'thrown', seat: 2, dice: [4, 1], score: 41, throws: 1, done: false },
      { type: 'stopped', seat: 2, score: 41 },
      { type: 'lost', seat: 2, loss: 2, lives: 4, mexes: 1 },
      { type: 'roundStarted', round: 2, starter: 2 },
    );

    expect(busy()).toBe(true);
    expect(message()).toBe('Anna gooit Mex!');
    expect(el.querySelector('.tray__mex')).not.toBeNull();
    await advance(2000);
    expect(message()).toBe('Bram gooit 41.');
    expect(text('.player__score')).toEqual(['', 'Mex', '41']);
    await advance(1100);
    expect(message()).toBe('Bram stopt op 41.');
    await advance(700);
    expect(message()).toBe('Bram was het laagst. Levens kwijt: 2.');
    await advance(2000);
    expect(message()).toBe('Bram begint de ronde.');
    expect(text('.player__score')).toEqual(['', '', '']);
    await advance(800);
    expect(busy()).toBe(false);
  });

  it('kondigt een gelijke laagste aan en maakt daarna de scores leeg', async () => {
    const { play, message, advance, text } = await render(
      view({ players: players({ score: 41 }, { score: 61 }, { score: 41 }) }),
    );
    play(
      view({ tie: true, limit: 1, limitFixed: true }),
      { type: 'tied', seats: [0, 2], score: 41 },
      { type: 'lost', seat: 0, loss: 1, lives: 0, mexes: 0 },
    );
    expect(message()).toBe('Gelijk laagst, dus nog een worp voor: Percy en Bram.');
    await advance(2000);
    expect(text('.player__score')).toEqual(['', '', '']);
    expect(text('.player__tag')).toEqual(['beslist mee', 'beslist mee']);
    expect(message()).toBe('Jij was het laagst en ligt eruit.');
  });

  it('legt de regel voor Mex uit die geldt, ook in het Engels', async () => {
    const { el } = await render(view({ settings: { lives: '3', mex: 'normal' } }), 'en');

    expect(el.querySelector('.mex__help')?.textContent).toContain('The lowest loses one life. The');
  });

  it('zet de focus op de tafel als je knop na je zet verdwijnt', async () => {
    const { el, all, submit, fixture } = await render(view());
    document.body.append(el);
    try {
      submit.mockImplementation(async () => {
        fixture.componentRef.setInput('activeSeats', [1]);
        await fixture.whenStable();
      });
      all('.actions button')[0].focus();
      all('.actions button')[0].click();
      await fixture.whenStable();
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('.mex__board')));
    } finally {
      el.remove();
    }
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined)).all('.player')).toHaveLength(0);
  });
});
