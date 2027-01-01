import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Hofpost, HofpostView } from './hofpost';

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

type Player = HofpostView['players'][number];

function players(...changes: Partial<Player>[]): Player[] {
  return SEATS.map(({ seatNo }) => ({
    seat: seatNo,
    tokens: 0,
    cards: 1,
    out: false,
    safe: false,
    discards: [],
    known: null,
    ...changes[seatNo],
  }));
}

function view(overrides: Partial<HofpostView> = {}): HofpostView {
  return {
    round: 1,
    phase: 'play',
    settings: { edition: '21-cards', tokens: 'standard' },
    goal: 5,
    deck: 10,
    open: [],
    turnSeat: 0,
    players: players(),
    hand: ['guard', 'handmaid'],
    moves: [
      { card: 'guard', targets: [1, 2] },
      { card: 'handmaid', targets: [] },
    ],
    ...overrides,
  };
}

const DEALT = { seq: 1, type: 'dealt', round: 1, starter: 0 };

async function render(state: HofpostView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Hofpost);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', SEATS);
  set('mySeatNo', 0);
  set('activeSeats', inputs['activeSeats'] ?? [state?.turnSeat ?? 0]);
  set('events', inputs['events'] ?? [DEALT]);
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
    hand: () => all('.court'),
    play: () => el.querySelector<HTMLButtonElement>('.hof__play'),
    text: (selector: string) => all(selector).map((node) => node.textContent?.trim()),
    message: () => el.querySelector('.hof__message')?.textContent?.trim(),
    tap: async (button: HTMLButtonElement) => {
      button.click();
      await fixture.whenStable();
    },
    refresh: () => {
      fixture.detectChanges();
      fixture.detectChanges();
    },
    advance: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    },
  };
}

describe('Hofpost', () => {
  afterEach(() => vi.useRealTimers());

  it('speelt de wachter na speler, gok en bevestigen', async () => {
    const { hand, all, tap, play, message, submit, text } = await render(view());
    expect(message()).toBe('Kies een kaart om te spelen.');

    await tap(hand()[0]);
    expect(message()).toBe('Tik op een speler.');
    expect(all('.player__pick')).toHaveLength(2);
    expect(play()?.disabled).toBe(true);

    await tap(all('.player__pick')[0]);
    expect(message()).toBe('Welke kaart heeft deze speler?');
    expect(text('.guess__name')).not.toContain('Wachter');
    await tap(all('.guess')[2]);
    expect(play()?.textContent?.trim()).toBe('Wachter op Anna: Baron');
    expect(submit).not.toHaveBeenCalled();

    await tap(play()!);
    expect(submit).toHaveBeenCalledWith({ type: 'play', card: 'guard', target: 1, guess: 'baron' });
  });

  it('speelt een kaart zonder doel na bevestigen', async () => {
    const { hand, tap, play, submit, all } = await render(view());
    await tap(hand()[1]);
    expect(all('.player__pick')).toHaveLength(0);
    await tap(play()!);

    expect(submit).toHaveBeenCalledWith({ type: 'play', card: 'handmaid' });
  });

  it('zet het enige mogelijke doel klaar en kan de prins op jezelf richten', async () => {
    const { hand, tap, play, submit } = await render(
      view({ hand: ['prince', 'guard'], moves: [{ card: 'prince', targets: [0] }] }),
    );
    await tap(hand()[0]);
    expect(play()?.textContent?.trim()).toBe('Speel Prins op jezelf');
    await tap(play()!);

    expect(submit).toHaveBeenCalledWith({ type: 'play', card: 'prince', target: 0 });
  });

  it('laat alleen de gravin toe als die verplicht is', async () => {
    const { hand, message } = await render(
      view({ hand: ['king', 'countess'], moves: [{ card: 'countess', targets: [] }] }),
    );

    expect(message()).toBe('Je moet de gravin spelen.');
    expect(hand().map((card) => card.disabled)).toEqual([true, false]);
  });

  it('waarschuwt voor de prinses en zegt het als iedereen beschermd is', async () => {
    const { hand, tap, message } = await render(
      view({
        hand: ['princess', 'guard'],
        moves: [
          { card: 'princess', targets: [] },
          { card: 'guard', targets: [] },
        ],
      }),
    );
    await tap(hand()[0]);
    expect(message()).toContain('lig je er meteen uit');
    await tap(hand()[1]);
    expect(message()).toBe('Iedereen is beschermd, dus deze kaart doet niets.');
  });

  it('laat bij de kanselier een kaart houden en de onderste kiezen', async () => {
    const { hand, tap, play, submit, all, message, text } = await render(
      view({ phase: 'keep', hand: ['baron', 'king', 'spy'], moves: [] }),
    );
    expect(message()).toBe('Welke kaart houd je?');
    await tap(hand()[1]);
    expect(text('.under__card')).toEqual(['Baron', 'Spion']);
    await tap(all('.under__card')[0]);
    await tap(play()!);

    // De laatste in de lijst komt helemaal onderop.
    expect(submit).toHaveBeenCalledWith({ type: 'keep', card: 'king', bottom: ['spy', 'baron'] });
  });

  it('toont wat je van een ander weet en wie beschermd is of eruit ligt', async () => {
    const { text, el } = await render(
      view({
        turnSeat: 1,
        moves: [],
        players: players(
          { out: true },
          { known: 'baron', discards: ['guard', 'spy'] },
          { safe: true },
        ),
      }),
    );

    expect(text('.player__note')).toEqual(['Ligt eruit', 'Heeft: Baron', 'Beschermd']);
    expect(text('.chip')).toEqual(['1', '0']);
    expect(el.textContent).toContain('0 zegels, gespeeld: Wachter, Spion');
    expect(el.querySelector('.hof__message')?.textContent).toContain('tot de volgende ronde');
  });

  it('houdt je keuze bij een poll-antwoord zonder nieuwe zet', async () => {
    const { hand, tap, set, fixture } = await render(view());
    await tap(hand()[0]);
    set('view', view());
    await fixture.whenStable();

    expect(hand()[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('speelt zetten af en toont pas daarna de nieuwe stand', async () => {
    const { set, refresh, text, message, busy, advance, hand } = await render(view());
    vi.useFakeTimers();
    set('events', [
      DEALT,
      { seq: 2, type: 'played', seat: 0, card: 'guard', target: 1, guess: 'baron', result: 'miss' },
      { seq: 3, type: 'played', seat: 1, card: 'priest', target: 0, guess: null, result: null },
      { seq: 4, type: 'played', seat: 2, card: 'baron', target: 1, guess: null, result: 'won' },
      { seq: 5, type: 'out', seat: 1, card: 'spy' },
    ]);
    set(
      'view',
      view({
        hand: ['handmaid', 'king'],
        players: players(
          { discards: ['guard'] },
          { discards: ['priest', 'spy'], out: true },
          { discards: ['baron'] },
        ),
      }),
    );
    refresh();

    expect(busy()).toBe(true);
    expect(message()).toBe('Jij speelt Wachter op Anna. Gok: Baron. Mis.');
    expect(text('.hand .court__name')).toEqual(['Hofdame']);
    expect(text('.chip')).toEqual(['1']);
    // De gespeelde kaart ligt groot in het midden.
    expect(text('.yard__spot .court__name')).toEqual(['Wachter']);
    await advance(1700);
    expect(message()).toBe('Anna speelt Priester op jou.');
    await advance(1700);
    expect(message()).toBe('Bram speelt Baron op Anna. De ander had de laagste kaart.');
    expect(text('.player__note')).toEqual([]);
    await advance(1700);
    expect(message()).toBe('Anna ligt eruit met Spion.');
    expect(text('.player__note')).toEqual(['Ligt eruit']);
    expect(text('dg-big-moment .title')).toEqual(['Van het hof!']);
    await advance(1300);
    expect(text('dg-big-moment .title')).toEqual([]);
    expect(busy()).toBe(false);
    expect(text('.hand .court__name')).toEqual(['Hofdame', 'Koning']);
    expect(hand().some((card) => card.disabled)).toBe(true);
  });

  it('houdt je andere kaart als de koning niets kan ruilen, en leest daarna je hand voor', async () => {
    const { set, refresh, text, advance, el } = await render(view({ hand: ['king', 'guard'] }));
    vi.useFakeTimers();
    set('events', [
      DEALT,
      { seq: 2, type: 'played', seat: 0, card: 'king', target: null, guess: null, result: null },
    ]);
    set(
      'view',
      view({ turnSeat: 1, moves: [], hand: ['guard'], players: players({}, { known: 'baron' }) }),
    );
    refresh();

    expect(text('.hand .court__name')).toEqual(['Wachter']);
    await advance(1700);
    expect(el.querySelector('.hof__board > .sr-only')?.textContent).toBe(
      'Anna heeft Baron. Jouw kaarten: Wachter.',
    );
  });

  const ENDED = {
    seq: 2,
    type: 'roundEnded',
    round: 1,
    winners: [1],
    spy: 0,
    hands: [
      { seat: 0, card: 'guard' },
      { seat: 1, card: 'king' },
    ],
    scores: [
      { seat: 0, round: 1, total: 1 },
      { seat: 1, round: 1, total: 3 },
      { seat: 2, round: 0, total: 0 },
    ],
  };

  it('toont na een ronde de zegels, hoogste eerst, tot je verder gaat', async () => {
    const { set, refresh, el, text, advance, busy, hand } = await render(
      view({ players: players({}, { known: 'baron' }) }),
    );
    vi.useFakeTimers();
    set('events', [
      DEALT,
      ENDED,
      { seq: 3, type: 'dealt', round: 2, starter: 1 },
      {
        seq: 4,
        type: 'played',
        seat: 2,
        card: 'handmaid',
        target: null,
        guess: null,
        result: null,
      },
    ]);
    set('view', view({ round: 2 }));
    refresh();

    expect(text('tbody th')).toEqual([]);
    expect(text('dg-open-hands .court__name')).toEqual(['Wachter', 'Koning']);
    await advance(3000);
    expect(text('tbody th')).toEqual(['Anna', 'Percy', 'Bram']);
    expect(text('.hof__result')).toEqual([
      'De stapel is op. Percy: Wachter, Anna: Koning. Zegel voor: Anna. Extra zegel voor de spion van Percy.',
    ]);
    expect(el.querySelector('.hof__meta')?.textContent).toContain('Ronde 1');
    await advance(60_000);
    expect(busy()).toBe(false);
    el.querySelector<HTMLButtonElement>('dg-round-nav .button')!.click();
    await advance(1);
    expect(el.querySelector('dg-round-summary')).toBeNull();
    // Wat je vorige ronde zag, geldt niet meer.
    expect(text('.player__note')).toEqual(['Beschermd']);
    await advance(1700);
    expect(hand()).toHaveLength(2);
  });

  it('toont na afloop de eindstand zonder verder-knop', async () => {
    const { text } = await render(view({ phase: 'over', turnSeat: null, hand: [], moves: [] }), {
      activeSeats: [],
      events: [DEALT, ENDED],
    });

    expect(text('tbody th')).toHaveLength(3);
    expect(text('dg-round-nav .button').map((label) => label.trim())).toEqual([
      'Bekijk de kaarten',
    ]);
  });

  it('geeft de focus terug aan de knop als de zet mislukt', async () => {
    const { hand, tap, play, el, fixture } = await render(view());
    document.body.append(el);
    try {
      await tap(hand()[1]);
      play()!.focus();
      await tap(play()!);
      await fixture.whenStable();
      expect(document.activeElement).toBe(play());
    } finally {
      el.remove();
    }
  });

  it('telt een gespeelde kaart meteen van de waaier af', async () => {
    const state = view();
    const before = {
      ...state,
      players: state.players.map((p) => ({ ...p, out: false, cards: p.seat === 0 ? 2 : 1 })),
    };
    const { set, refresh, el } = await render(before);
    const fan = () =>
      el.querySelector('.player--me dg-card-back-fan .sr-only')?.textContent?.trim();
    expect(fan()).toBe('2 kaarten in de hand');
    vi.useFakeTimers();
    set('events', [
      DEALT,
      { seq: 2, type: 'played', seat: 0, card: 'handmaid', target: null },
      { seq: 3, type: 'kept', seat: 1, returned: 2 },
    ]);
    refresh();
    expect(fan()).toBe('1 kaart in de hand');
  });

  it('stopt met afspelen als de speler weggaat', async () => {
    const { set, refresh, fixture, advance } = await render(view());
    vi.useFakeTimers();
    set('events', [
      DEALT,
      { seq: 2, type: 'kept', seat: 1, returned: 2 },
      { seq: 3, type: 'kept', seat: 2, returned: 2 },
    ]);
    refresh();
    await advance(100);
    fixture.destroy();
    // Net na de eerste stap: de tweede mag geen nieuwe wachttijd meer starten.
    await vi.advanceTimersByTimeAsync(850);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('legt de kaarten van de gekozen uitgave uit, ook in het Engels', async () => {
    const small = await render(view({ settings: { edition: '16-cards', tokens: 'short' } }), {
      lang: 'en',
    });

    expect(small.el.querySelectorAll('.overview li')).toHaveLength(8);
    expect(small.el.querySelector('.overview')?.textContent).toContain('8 Princess');
    expect(small.el.querySelector('.overview')?.textContent).not.toContain('Spy');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined, { events: [] })).hand()).toHaveLength(0);
  });
});
