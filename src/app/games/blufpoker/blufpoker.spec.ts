import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Blufpoker, BlufpokerView } from './blufpoker';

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

const ALL = [
  211, 221, 311, 321, 322, 331, 332, 411, 421, 422, 431, 432, 433, 441, 442, 443, 511, 521, 522,
  531, 532, 533, 541, 542, 543, 544, 551, 552, 553, 554, 611, 621, 622, 631, 632, 633, 641, 642,
  643, 644, 651, 652, 653, 654, 655, 661, 662, 663, 664, 665, 111, 222, 333, 444, 555, 666,
];
const above = (value: number) => ALL.slice(ALL.indexOf(value) + 1);
const dice = (...values: (number | null)[]) => values.map((value) => ({ value, open: false }));

function view(overrides: Partial<BlufpokerView> = {}): BlufpokerView {
  return {
    round: 1,
    phase: 'open',
    settings: { points: '7', end: 'last-standing', rethrow: 'one-throw' },
    turnSeat: 0,
    nextSeat: 1,
    direction: 1,
    chooseDirection: true,
    players: SEATS.map(({ seatNo }) => ({ seat: seatNo, points: 0, out: false })),
    value: null,
    announcerSeat: null,
    dice: dice(null, null, null),
    throws: 0,
    throwable: [0, 1, 2],
    canLook: false,
    announcements: [],
    ...overrides,
  };
}

const RESPOND = view({
  phase: 'respond',
  value: 642,
  announcerSeat: 1,
  chooseDirection: false,
  throwable: [],
});
const TURN = view({
  phase: 'turn',
  value: 642,
  announcerSeat: 1,
  chooseDirection: false,
  dice: dice(6, 4, 1),
  announcements: above(642),
});
const START = { seq: 1, type: 'roundStarted', round: 1, starter: 0 };

async function render(state: BlufpokerView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [GamePlayback] });
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Blufpoker);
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
    fixture,
    set,
    submit,
    all,
    busy: () => TestBed.inject(GamePlayback).busy(),
    labels: () => all('.actions button').map((button) => button.textContent?.trim()),
    options: () =>
      [...el.querySelectorAll<HTMLOptionElement>('#bluf-value option')].map((o) => +o.value),
    select: () => el.querySelector<HTMLSelectElement>('#bluf-value')!,
    message: () => el.querySelector('.bluf__message')?.textContent?.trim(),
    die: async (index: number) => {
      all('.die')[index].click();
      await fixture.whenStable();
    },
    press: async (label: string) => {
      all('.actions button')
        .find((button) => button.textContent?.trim() === label)!
        .click();
      await fixture.whenStable();
    },
    play: (state: BlufpokerView, ...events: object[]) => {
      vi.useFakeTimers();
      set('events', [START, ...events.map((event, i) => ({ seq: i + 2, ...event }))]);
      set('view', state);
      fixture.detectChanges();
      fixture.detectChanges();
    },
    advance: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    },
  };
}

describe('Blufpoker', () => {
  afterEach(() => vi.useRealTimers());

  it('laat de beginner gooien en de richting omdraaien', async () => {
    const { labels, press, submit, message } = await render(view());
    expect(message()).toBe('Jij begint de ronde.');
    expect(labels()).toEqual(['Na jou: Anna', 'Gooi']);

    await press('Na jou: Anna');
    expect(labels()[0]).toBe('Na jou: Bram');
    await press('Gooi');
    expect(submit).toHaveBeenCalledWith({ type: 'throw', dice: [0, 1, 2], direction: -1 });
  });

  it('biedt na twee worpen een blinde derde aan, of melden', async () => {
    const { labels, press, submit, select } = await render(
      view({ throws: 2, chooseDirection: false, dice: dice(2, 6, 4), announcements: ALL }),
    );
    expect(labels()).toEqual(['Gooi opnieuw, blind', 'Melden']);

    await press('Melden');
    expect(select().value).toBe('642');
    await press('Meld 642');
    expect(submit).toHaveBeenCalledWith({ type: 'announce', value: 642, open: [] });
  });

  it('laat je een melding geloven of bluf roepen', async () => {
    const { labels, press, submit, message } = await render(RESPOND);
    expect(message()).toBe('Anna meldt 642. Geloof je dat?');
    expect(labels()).toEqual(['Ik geloof het', 'Bluf!']);

    await press('Bluf!');
    expect(submit).toHaveBeenCalledWith({ type: 'bluff' });
    await press('Ik geloof het');
    expect(submit).toHaveBeenCalledWith({ type: 'believe' });
  });

  it('laat je onder de beker kijken of blind hoger melden', async () => {
    const { labels, press, submit, options, all } = await render(
      view({ ...TURN, dice: dice(null, null, null), throwable: [], canLook: true }),
    );
    expect(labels()).toEqual(['Kijk onder de beker', 'Blind doorgeven']);

    await press('Blind doorgeven');
    expect(options()).toEqual(above(642));
    expect(all('.die').every((die) => die.disabled)).toBe(true);
    await press('Meld 643');
    expect(submit).toHaveBeenCalledWith({ type: 'announce', value: 643, open: [] });
    await press('Terug');
    await press('Kijk onder de beker');
    expect(submit).toHaveBeenLastCalledWith({ type: 'look' });
  });

  it('gooit alleen de gekozen stenen opnieuw', async () => {
    const { die, press, submit, all } = await render(TURN);
    const button = () => all('.actions button')[0];
    expect(button().disabled).toBe(true);
    await die(2);
    await die(1);
    expect(all('.die')[1].getAttribute('aria-pressed')).toBe('true');
    await press('Gooi opnieuw: 2');

    expect(submit).toHaveBeenCalledWith({ type: 'throw', dice: [1, 2] });
  });

  it('kiest bij steen voor steen steeds een steen', async () => {
    const { die, press, submit } = await render(
      view({ ...TURN, settings: { ...TURN.settings, rethrow: 'one-by-one' } }),
    );
    await die(0);
    await die(2);
    await press('Gooi opnieuw: 1');

    expect(submit).toHaveBeenCalledWith({ type: 'throw', dice: [2] });
  });

  it('legt stenen open en laat dan alleen passende meldingen zien', async () => {
    const { die, press, submit, options, select, fixture } = await render(
      view({ ...TURN, throwable: [], dice: dice(6, 6, 1) }),
    );
    expect(select().value).toBe('661');
    await die(0);
    await die(1);
    expect(options()).toEqual([661, 662, 663, 664, 665, 666]);

    select().value = '665';
    select().dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await press('Meld 665');
    expect(submit).toHaveBeenCalledWith({ type: 'announce', value: 665, open: [0, 1] });
  });

  it('houdt je gekozen melding bij het openleggen van een steen en bij een poll-antwoord', async () => {
    const state = view({ ...TURN, throwable: [], dice: dice(6, 6, 1) });
    const { die, select, set, fixture } = await render(state);
    select().value = '664';
    select().dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await die(0);
    expect(select().value).toBe('664');
    set('view', structuredClone(state));
    await fixture.whenStable();
    expect(select().value).toBe('664');

    // Past hij niet meer, dan komt de echte waarde terug.
    await die(2);
    expect(select().value).toBe('661');
  });

  it('geeft alle hogere meldingen als er niets bij de open stenen past', async () => {
    const { options } = await render(
      view({
        ...TURN,
        value: 654,
        throwable: [],
        dice: [
          { value: 2, open: true },
          { value: 1, open: true },
          { value: 6, open: false },
        ],
        announcements: above(654),
      }),
    );

    expect(options()).toEqual(above(654));
  });

  it('laat je na een geloofde poker drie keer zelf gooien', async () => {
    const first = view({ phase: 'poker', value: 333, announcerSeat: 1, chooseDirection: false });
    const { press, submit, message, set, fixture, die } = await render(first);
    expect(message()).toBe('Gooi zelf een poker, minstens 333. Worpen over: 3.');
    await press('Gooi');
    expect(submit).toHaveBeenCalledWith({ type: 'throw', dice: [0, 1, 2] });

    set(
      'view',
      view({ ...first, throws: 1, dice: dice(4, 4, 1).map((d) => ({ ...d, open: true })) }),
    );
    await fixture.whenStable();
    await die(2);
    await press('Gooi opnieuw: 1');
    expect(submit).toHaveBeenLastCalledWith({ type: 'throw', dice: [2] });
  });

  it('verbergt stenen die je niet mag zien en benoemt wat je wel ziet', async () => {
    const { all, el } = await render(
      view({
        ...RESPOND,
        dice: [
          { value: 6, open: true },
          { value: null, open: false },
          { value: null, open: false },
        ],
      }),
    );

    expect(all('.die').map((die) => die.getAttribute('aria-label'))).toEqual([
      'Steen 1: 6, open',
      'Steen 2: onder de beker',
      'Steen 3: onder de beker',
    ]);
    expect(el.querySelector('.cup')).not.toBeNull();
  });

  it('houdt je keuze bij een poll-antwoord zonder nieuwe zet', async () => {
    const { die, set, fixture, all } = await render(TURN);
    await die(1);
    set('view', structuredClone(TURN));
    await fixture.whenStable();

    expect(all('.die')[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('speelt een ronde af: melden, bluf, beker omhoog en strafpunt', async () => {
    const { play, message, advance, busy, el, all, labels } = await render(view());
    const points = () => all('.player__points').map((node) => node.textContent);
    play(
      view({
        round: 2,
        players: view().players.map((p) => ({ ...p, points: p.seat === 1 ? 1 : 0 })),
      }),
      { type: 'announced', seat: 1, value: 654, blind: false, dice: [6, null, null] },
      {
        type: 'revealed',
        seat: 2,
        announcer: 1,
        value: 654,
        dice: [6, 4, 1],
        real: 641,
        honest: false,
      },
      { type: 'penalty', seat: 1, points: 1, out: false },
      { type: 'roundStarted', round: 2, starter: 0 },
    );

    expect(busy()).toBe(true);
    expect(labels()).toEqual([]);
    expect(message()).toBe('Anna meldt 654.');
    expect(el.querySelector('.bluf__value')?.textContent).toContain('654');
    await advance(1500);
    expect(message()).toBe('Bram roept bluf! Er ligt 641. Anna blufte!');
    expect(el.querySelector('.cup')).toBeNull();
    expect(points()).toEqual(['0', '0', '0']);
    await advance(2800);
    expect(message()).toBe('Anna krijgt een strafpunt.');
    expect(points()).toEqual(['0', '1', '0']);
    await advance(1600);
    expect(message()).toBe('Jij begint de ronde.');
    expect(el.querySelector('.cup')).not.toBeNull();
    await advance(900);
    expect(busy()).toBe(false);
    expect(labels()).toContain('Gooi');
  });

  it('spreekt je aan als het over jou gaat', async () => {
    const { play, message, advance } = await render(RESPOND);
    play(
      RESPOND,
      { type: 'believed', seat: 0 },
      { type: 'looked', seat: 0 },
      { type: 'thrown', seat: 0, count: 1, open: [0], blind: false, next: 1 },
      { type: 'pokerThrown', seat: 0, dice: [1, 2, 3], thrown: [0, 1, 2], left: 0 },
      { type: 'tied', value: 333 },
      { type: 'penalty', seat: 0, points: 7, out: true },
    );
    for (const [text, ms] of [
      ['Jij gelooft het.', 300],
      ['Je kijkt onder de beker.', 200],
      ['Je gooit.', 350],
      ['Je gooit voor een poker. Worpen over: 0.', 700],
      ['Precies even hoog: niemand krijgt een strafpunt.', 1800],
      ['Jij krijgt een strafpunt en ligt eruit.', 1600],
    ] as const) {
      expect(message()).toBe(text);
      await advance(ms);
    }
  });

  it('stopt met afspelen als de speler weggaat', async () => {
    const { play, advance, fixture } = await render(view());
    play(view(), { type: 'looked', seat: 1 }, { type: 'looked', seat: 2 });
    await advance(100);
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(750);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('legt het gekozen einde uit, ook in het Engels', async () => {
    const { el } = await render(
      view({ settings: { points: '3', end: 'one-loser', rethrow: 'one-throw' } }),
      { lang: 'en' },
    );

    expect(el.querySelector('.bluf__help')?.textContent).toContain('Everybody else wins.');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined)).all('.die')).toHaveLength(0);
  });
});
