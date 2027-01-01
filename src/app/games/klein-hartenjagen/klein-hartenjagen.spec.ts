import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { KleinHartenjagen, KleinHartenjagenView } from './klein-hartenjagen';

const NAMES = ['Percy', 'Anna', 'Bram'];
const SEATS: readonly SeatView[] = NAMES.map((name, seatNo) => ({
  seatNo,
  kind: 'human',
  name,
  isCreator: seatNo === 0,
  isPromoted: false,
  botLevel: null,
  isAway: false,
  isReady: true,
}));

function players(points: readonly number[] = [0, 0, 0], round: readonly number[] = [0, 0, 0]) {
  return points.map((value, seat) => ({ seat, points: value, roundPoints: round[seat], cards: 3 }));
}

function view(overrides: Partial<KleinHartenjagenView> = {}): KleinHartenjagenView {
  return {
    round: 1,
    phase: 'play',
    settings: { end: '50', countdown: 'off', zero: 'exact', pit: 'others-15', firstTrick: 'free' },
    down: false,
    dealerSeat: 2,
    turnSeat: 0,
    players: players(),
    hand: ['S7', 'SK', 'HA'],
    legal: ['S7', 'SK', 'HA'],
    trick: [],
    lastTrick: null,
    ...overrides,
  };
}

const DEALT = { seq: 1, type: 'dealt', round: 1, dealer: 2 };

async function render(
  state: KleinHartenjagenView | undefined,
  inputs: Record<string, unknown> = {},
) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(KleinHartenjagen);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', SEATS);
  set('mySeatNo', 0);
  set('activeSeats', inputs['activeSeats'] ?? [state?.turnSeat ?? 0]);
  set('events', inputs['events'] ?? [DEALT]);
  set('submit', submit);
  fixture.detectChanges();
  await Promise.resolve();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    el,
    fixture,
    set,
    submit,
    busy: () => TestBed.inject(GamePlayback).busy(),
    hand: () => [...el.querySelectorAll<HTMLButtonElement>('dg-card-hand button')],
    pit: () => [...el.querySelectorAll<HTMLButtonElement>('.pit .button')],
    tap: async (button: HTMLButtonElement) => {
      button.click();
      await Promise.resolve();
      fixture.detectChanges();
    },
    message: () => el.querySelector('.harten__message')?.textContent?.trim(),
    table: () => [...el.querySelectorAll('.trick__name')].map((node) => node.textContent),
    winner: () => el.querySelector('.trick__card--winner .trick__name')?.textContent,
    points: () =>
      [...el.querySelectorAll('.player__points')].map((node) =>
        node.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    advance: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    },
  };
}

describe('KleinHartenjagen', () => {
  afterEach(() => vi.useRealTimers());

  it('speelt een kaart pas na de tweede tik', async () => {
    const { hand, tap, submit, message } = await render(view());
    expect(message()).toBe('Speel een kaart om de slag te beginnen.');

    await tap(hand()[1]);
    expect(message()).toBe('Tik nog een keer op schoppen heer om te spelen.');
    expect(hand()[1].getAttribute('aria-pressed')).toBe('true');
    expect(submit).not.toHaveBeenCalled();
    await tap(hand()[1]);
    expect(submit).toHaveBeenCalledWith({ type: 'play', card: 'SK' });
  });

  it('laat alleen kaarten toe die mogen en zegt waarom', async () => {
    const { hand, message } = await render(
      view({ trick: [{ seat: 2, card: 'S9' }], legal: ['S7', 'SK'] }),
    );

    expect(message()).toBe('Je moet schoppen bekennen.');
    expect(hand().map((card) => card.disabled)).toEqual([false, false, true]);
    expect(hand()[2].classList).toContain('fan-card--dimmed');
  });

  it('zegt het als je de kleur niet hebt', async () => {
    const { message } = await render(view({ trick: [{ seat: 2, card: 'D9' }] }));

    expect(message()).toBe('Je hebt geen ruiten: elke kaart mag.');
  });

  it('dimt niets als een ander aan de beurt is', async () => {
    const { hand, el } = await render(view({ turnSeat: 1, legal: [] }));

    expect(hand().every((card) => card.disabled)).toBe(true);
    expect(el.querySelector('.fan-card--dimmed')).toBeNull();
    expect(el.querySelector('.trick__empty')?.textContent).toContain('Anna komt uit.');
  });

  it('houdt je keuze bij een poll-antwoord zonder nieuwe zet', async () => {
    const { hand, tap, set, fixture } = await render(view());
    await tap(hand()[0]);
    set('view', view());
    fixture.detectChanges();

    expect(hand()[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('speelt een slag af en telt de punten pas als hij gepakt is', async () => {
    const start = view({ turnSeat: 2, legal: [], trick: [{ seat: 1, card: 'H7' }] });
    const { set, fixture, table, winner, points, message, busy, advance } = await render(start);
    vi.useFakeTimers();
    const cards = [
      { seat: 1, card: 'H7' },
      { seat: 2, card: 'SQ' },
      { seat: 0, card: 'HA' },
    ];
    set('events', [
      DEALT,
      { seq: 2, type: 'played', ...cards[1] },
      { seq: 3, type: 'played', ...cards[2] },
      { seq: 4, type: 'trick', seat: 0, points: 7, cards },
    ]);
    set(
      'view',
      view({
        hand: ['S7', 'SK'],
        legal: ['S7', 'SK'],
        players: players([0, 0, 0], [7, 0, 0]),
        lastTrick: { seat: 0, points: 7, cards },
      }),
    );
    fixture.detectChanges();
    fixture.detectChanges();

    expect(busy()).toBe(true);
    expect(table()).toEqual(['Anna', 'Bram']);
    expect(message()).toBe('Bram: schoppen vrouw');
    expect(points()).toEqual(['0', '0', '0']);
    await advance(650);
    expect(table()).toEqual(['Anna', 'Bram', 'Percy']);
    await advance(650);
    expect(winner()).toBe('Percy');
    expect(message()).toBe('Jij pakt de slag: 7 strafpunten.');
    expect(points()).toEqual(['0 +7', '0', '0']);
    await advance(1400);
    expect(busy()).toBe(false);
    expect(table()).toEqual([]);
    const last = fixture.nativeElement.querySelector('.harten__more p').textContent;
    expect(last).toBe(
      'Anna: harten 7, Bram: schoppen vrouw, Percy: harten aas. Jij pakt de slag: 7 strafpunten.',
    );
  });

  it('toont na een ronde de stand en verbergt de nieuwe hand tot je verder gaat', async () => {
    const { set, fixture, el, advance, busy, hand, message } = await render(view());
    vi.useFakeTimers();
    set('events', [
      DEALT,
      { seq: 2, type: 'pit', seat: 1 },
      {
        seq: 3,
        type: 'roundEnded',
        round: 1,
        turned: true,
        scores: [
          { seat: 0, round: 15, total: 52 },
          { seat: 1, round: 0, total: 9 },
          { seat: 2, round: 15, total: 20 },
        ],
      },
      { seq: 4, type: 'dealt', round: 2, dealer: 0 },
    ]);
    set('view', view({ round: 2, down: true, players: players([52, 9, 20]) }));
    fixture.detectChanges();
    fixture.detectChanges();
    expect(hand()).toHaveLength(0);
    await advance(2200);
    expect(el.querySelector('caption')).toBeNull();
    expect(message()).toBe('Dit was de laatste slag');
    await advance(3000);

    expect(el.querySelector('caption')?.textContent?.trim()).toBe('Stand na ronde 1');
    expect([...el.querySelectorAll('tbody th')].map((node) => node.textContent)).toEqual([
      'Anna',
      'Bram',
      'Percy',
    ]);
    expect(el.querySelector('.harten__turned')).not.toBeNull();
    await advance(60_000);
    expect(busy()).toBe(false);
    el.querySelector<HTMLButtonElement>('dg-round-nav .button')!.click();
    await advance(1);
    expect(el.querySelector('dg-round-summary')).toBeNull();
    expect(hand()).toHaveLength(3);
    expect(el.querySelector('.harten__meta')?.textContent).toContain('terug naar 0');
  });

  it('toont de laatste slag nog met de oude ronde als daarna het terugtellen begint', async () => {
    const { set, fixture, el, advance, points } = await render(view());
    vi.useFakeTimers();
    const scores = [0, 1, 2].map((seat) => ({ seat, round: 5, total: 50 }));
    set('events', [
      DEALT,
      { seq: 2, type: 'trick', seat: 0, points: 5, cards: [] },
      { seq: 3, type: 'roundEnded', round: 1, turned: true, scores },
      { seq: 4, type: 'dealt', round: 2, dealer: 0 },
    ]);
    set('view', view({ round: 2, down: true, players: players([50, 50, 50]) }));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(points()[0]).toBe('0 +5');
    expect(el.querySelector('.harten__meta')?.textContent).toBe('Ronde 1, tot 50 punten');
    await advance(1400);
    expect(el.querySelector('.harten__meta')?.textContent).toBe('Ronde 1, tot 50 punten');
  });

  it('laat de speler met een pit kiezen', async () => {
    const { pit, tap, submit, message } = await render(view({ phase: 'pit', hand: [], legal: [] }));
    expect(message()).toBe('Je hebt een pit! Wat doe je met de 15 punten?');

    await tap(pit()[0]);
    expect(message()).toBe('Tik nog een keer: de anderen krijgen er 15 bij.');
    await tap(pit()[1]);
    expect(submit).not.toHaveBeenCalled();
    expect(pit().map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    await tap(pit()[1]);
    expect(submit).toHaveBeenCalledWith({ type: 'pit', option: 'self' });
  });

  it('legt uit waarom strafkaarten in de eerste slag gedimd zijn', async () => {
    const { message, set, fixture } = await render(view({ legal: ['S7', 'SK'] }));
    expect(message()).toBe('Begin de slag. In de eerste slag mag je geen strafkaart spelen.');

    set('view', view({ legal: ['S7', 'SK'], trick: [{ seat: 2, card: 'D9' }] }));
    fixture.detectChanges();
    expect(message()).toBe('Je hebt geen ruiten. In de eerste slag mag je geen strafkaart spelen.');

    const hand = ['CJ', 'CK'];
    set('view', view({ hand, legal: ['CK'], trick: [{ seat: 2, card: 'C9' }] }));
    fixture.detectChanges();
    expect(message()).toBe('Je moet klaveren bekennen, in de eerste slag zonder strafkaart.');
  });

  it('toont na afloop de eindstand met wat iedereen er in de laatste ronde bij kreeg', async () => {
    const scores = [
      { seat: 0, round: 0, total: 10 },
      { seat: 1, round: 15, total: 51 },
      { seat: 2, round: 15, total: 20 },
    ];
    const { el, points, message } = await render(
      view({
        phase: 'over',
        turnSeat: null,
        hand: [],
        legal: [],
        players: players([10, 51, 20], [15, 0, 0]),
      }),
      { activeSeats: [], events: [DEALT, { seq: 2, type: 'roundEnded', round: 1, scores }] },
    );

    expect([...el.querySelectorAll('tbody td')].map((node) => node.textContent)).toEqual([
      '0',
      '10',
      '15',
      '20',
      '15',
      '51',
    ]);
    expect(el.querySelector('dg-round-nav')?.textContent?.trim()).toBe('Bekijk de tafel');
    expect(points()).toEqual(['10', '51', '20']);
    expect(message()).toBe('Stand na ronde 1');
  });

  it('verbergt de nieuwe hand ook als er tijdens het afspelen gedeeld wordt', async () => {
    const { set, fixture, advance, hand } = await render(view());
    vi.useFakeTimers();
    const played = { seq: 2, type: 'played', seat: 0, card: 'S7' };
    set('events', [DEALT, played]);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(hand()).toHaveLength(3);
    await advance(100);
    set('events', [DEALT, played, { seq: 3, type: 'dealt', round: 2, dealer: 0 }]);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(hand()).toHaveLength(0);
    await advance(650);
    expect(hand()).toHaveLength(3);
  });

  it('geeft de focus terug aan de gekozen kaart als de zet mislukt', async () => {
    const { hand, tap, el, fixture } = await render(view());
    document.body.append(el);
    try {
      await tap(hand()[1]);
      hand()[1].focus();
      await tap(hand()[1]);
      await fixture.whenStable();
      expect(document.activeElement).toBe(hand()[1]);
    } finally {
      el.remove();
    }
  });

  it('laat zien dat een ander over de pit kiest', async () => {
    const { pit, message } = await render(view({ phase: 'pit', turnSeat: 1, hand: [], legal: [] }));

    expect(pit()).toHaveLength(0);
    expect(message()).toBe('Anna heeft een pit en kiest wat ermee gebeurt.');
  });

  it('toont op de terugweg dat punten eraf gaan', async () => {
    const { points } = await render(view({ down: true, players: players([40, 0, 0], [6, 0, 0]) }));

    expect(points()[0]).toBe('40 −6');
  });

  it('stopt met afspelen als de speler weggaat', async () => {
    const { set, fixture, advance } = await render(view());
    vi.useFakeTimers();
    set('events', [
      DEALT,
      { seq: 2, type: 'played', seat: 0, card: 'S7' },
      { seq: 3, type: 'played', seat: 1, card: 'S8' },
    ]);
    fixture.detectChanges();
    await advance(100);
    fixture.destroy();
    // Net na de eerste kaart: de tweede mag geen nieuwe wachttijd meer starten.
    await vi.advanceTimersByTimeAsync(600);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('legt de gekozen regels uit, ook in het Engels', async () => {
    const settings = {
      end: '30',
      countdown: 'on',
      zero: 'past',
      pit: 'choose',
      firstTrick: 'no-penalty-cards',
    } as const;
    const { el } = await render(view({ settings }), { lang: 'en' });

    expect(el.textContent).toContain('on 0 or below wins');
    expect(el.textContent).toContain('15 off your own score');
    expect(el.textContent).toContain('first trick');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined, { events: [] })).hand()).toHaveLength(0);
  });

  it('toont per speler een waaier met de kaarten die hij nu nog heeft', async () => {
    vi.useFakeTimers();
    const state = view();
    const { el, set, fixture, advance } = await render(state);
    const counts = () => [...el.querySelectorAll('.player .count')].map((n) => n.textContent);
    const before = state.players.map((player) => player.cards);
    const now = before.map((cards, seat) => (seat === 1 || seat === 2 ? cards - 1 : cards));
    set('events', [
      DEALT,
      { seq: 2, type: 'played', seat: 1, card: 'S9' },
      { seq: 3, type: 'played', seat: 2, card: 'S8' },
    ]);
    set(
      'view',
      view({ players: state.players.map((player, i) => ({ ...player, cards: now[i] })) }),
    );
    fixture.detectChanges();
    fixture.detectChanges();
    // De kaart van speler 2 ligt nog niet op tafel, dus die telt nog mee.
    expect(counts()).toEqual(now.map((cards, i) => String(i === 2 ? before[2] : cards)));
    await advance(5000);
    expect(counts()).toEqual(now.map(String));
  });
});
