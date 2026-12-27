import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { CityPlayerView, CityView } from './city-cards';
import { StadEnKroon } from './stad-en-kroon';

const seats: SeatView[] = ['Percy', 'Anna', 'Bram'].map((name, seatNo) => ({
  seatNo,
  kind: 'human',
  name,
  isCreator: seatNo === 0,
  isPromoted: false,
  botLevel: null,
  isAway: false,
  isReady: true,
}));

const player = (seat: number, overrides: Partial<CityPlayerView> = {}): CityPlayerView => ({
  seat,
  gold: 2,
  cards: 4,
  city: [],
  points: 0,
  roles: [],
  chosen: 1,
  ...overrides,
});

type Options = NonNullable<CityView['options']>;
const options = (overrides: Partial<Options> = {}): Options => ({
  gather: false,
  cards: true,
  drawn: null,
  keep: 0,
  build: [],
  buildsLeft: 1,
  income: 0,
  name: [],
  magic: false,
  destroy: {},
  workshop: false,
  pawn: false,
  end: true,
  ...overrides,
});

const view = (overrides: Partial<CityView> = {}): CityView => ({
  settings: { cityPlan: 'standard', purple: 'on' },
  size: 8,
  round: 1,
  crownSeat: 1,
  firstSeat: null,
  deck: 40,
  activeSeat: 0,
  players: [player(0), player(1, { city: ['kapel', 'burcht'] }), player(2)],
  hand: ['kapel', 'slot', 'doolhof'],
  myRoles: [4],
  passed: [5],
  draft: null,
  open: [2],
  called: 4,
  role: 4,
  murdered: null,
  robbed: null,
  revealed: [],
  options: options(),
  result: null,
  ...overrides,
});

const START = { seq: 1, type: 'roundStarted', round: 1, seat: 1, open: [2] };

async function render(state: CityView | undefined, active = [0], lang: 'nl' | 'en' = 'nl') {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang(lang);
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(StadEnKroon);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', seats);
  set('mySeatNo', 0);
  set('activeSeats', active);
  set('events', [START]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const all = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
  const find = (text: string) =>
    all('.board button, .bar button').find((node) => node.textContent?.includes(text)) as
      HTMLButtonElement | undefined;
  return {
    el,
    all,
    set,
    submit,
    find,
    wait: () => fixture.whenStable(),
    click: async (text: string) => {
      find(text)?.click();
      await fixture.whenStable();
    },
    message: () => el.querySelector('.message p')?.textContent,
    actions: () => all('.actions button').map((node) => node.textContent?.trim()),
  };
}

describe('StadEnKroon', () => {
  afterEach(() => vi.useRealTimers());

  it('toont niets zonder stand', async () => {
    const { el } = await render(undefined);
    expect(el.querySelector('.game')).toBeNull();
  });

  it('laat je een rol kiezen en bevestigen', async () => {
    const state = view({
      role: null,
      options: null,
      myRoles: [],
      draft: { left: 3, dropping: false, choices: [1, 4, 6] },
    });
    const { click, submit, message, find, set, wait } = await render(state);
    expect(message()).toBe('Kies in het geheim je rol voor deze ronde.');
    expect(find('Kies een rol')?.disabled).toBe(true);
    await click('Koopman');
    expect(message()).toBe('1 goud extra, en 1 goud per groen gebouw.');
    // Een nieuw antwoord met dezelfde stand laat je keuze staan.
    set('view', { ...state });
    await wait();
    await click('Neem Koopman');
    expect(submit).toHaveBeenCalledWith({ type: 'takeRole', role: 6 });

    set('view', { ...state, draft: { left: 2, dropping: true, choices: [1, 4] } });
    await wait();
    await click('Moordenaar');
    await click('Leg Moordenaar weg');
    expect(submit).toHaveBeenLastCalledWith({ type: 'dropRole', role: 1 });
  });

  it('biedt goud, kaarten en inkomen aan', async () => {
    const state = view({ options: options({ gather: true, end: false, income: 2 }) });
    const { actions, click, submit, set, wait, find } = await render(state);
    expect(actions()).toEqual(['2 goud voor geel', 'Pak 2 goud', 'Trek kaarten']);
    await click('2 goud voor geel');
    await click('Pak 2 goud');
    await click('Trek kaarten');
    expect(submit.mock.calls.map(([move]) => move)).toEqual([
      { type: 'income' },
      { type: 'gather', what: 'gold' },
      { type: 'gather', what: 'cards' },
    ]);
    set('view', view({ role: 6, options: options({ gather: true, cards: false }) }));
    await wait();
    expect(find('Pak 3 goud')).toBeDefined();
    expect(find('Trek kaarten')?.disabled).toBe(true);
  });

  it('laat je kiezen welke getrokken kaarten je houdt', async () => {
    const { click, submit, set, wait, find, message } = await render(
      view({ options: options({ drawn: ['werf', 'abdij'], keep: 1, end: false }) }),
    );
    expect(find('Houd')?.disabled).toBe(true);
    await click('Werf');
    await click('Abdij');
    expect(message()).toBe('Abdij: blauw, 2 goud.');
    await click('Houd Abdij');
    expect(submit).toHaveBeenCalledWith({ type: 'keep', cards: ['abdij'] });

    set(
      'view',
      view({ options: options({ drawn: ['werf', 'werf', 'abdij'], keep: 2, end: false }) }),
    );
    await wait();
    await click('Abdij');
    expect(find('Houd Abdij')?.disabled).toBe(true);
    await click('Werf');
    await click('Houd Abdij, Werf');
    expect(submit).toHaveBeenLastCalledWith({ type: 'keep', cards: ['abdij', 'werf'] });
  });

  it('bouwt een gekozen kaart en zegt anders waarom het niet kan', async () => {
    const state = view({ options: options({ build: ['kapel'], pawn: true }) });
    const { click, submit, message, find, set, wait, actions } = await render(state);
    expect(message()).toBe('Jij bent Koning. Tik een kaart aan om te bouwen (nog 1).');
    await click('Kapel');
    await click('Bouw Kapel (1 goud)');
    await click('Verpand Kapel');
    expect(submit.mock.calls.map(([move]) => move)).toEqual([
      { type: 'build', card: 'kapel' },
      { type: 'pawn', card: 'kapel' },
    ]);
    await click('Slot');
    expect(find('Bouw Slot')).toBeUndefined();
    expect(message()).toBe('Slot: geel, 4 goud. Je hebt niet genoeg goud.');

    const reasons: [Partial<CityView>, string][] = [
      [{ options: options({ gather: true, end: false }) }, 'Neem eerst goud of kaarten.'],
      [{ options: options({ buildsLeft: 0 }) }, 'Je mag deze beurt niets meer bouwen.'],
      [{ players: [player(0, { city: ['slot'] }), player(1)] }, 'Dit gebouw staat al in je stad.'],
    ];
    for (const [change, reason] of reasons) {
      set('view', view({ round: 2 }));
      await wait();
      set('view', view(change));
      await wait();
      await click('Slot');
      expect(message()).toContain(reason);
    }
    expect(actions()).toEqual(['Beurt klaar']);
  });

  it('noemt een rol en laat zien wat je doorgaf', async () => {
    const { click, submit, message, el, actions } = await render(
      view({ role: 1, myRoles: [1], options: options({ name: [3, 5], gather: true, end: false }) }),
    );
    await click('Vermoord een rol');
    expect(message()).toBe('Welke rol noem je?');
    expect(el.querySelectorAll('.pick__note')).toHaveLength(1);
    await click('Prediker');
    await click('Vermoord: Prediker');
    expect(submit).toHaveBeenCalledWith({ type: 'murder', role: 5 });
    await click('Terug');
    expect(actions()).toContain('Pak 2 goud');
  });

  it('ruilt met een speler of wisselt eigen kaarten om', async () => {
    const { click, submit, find } = await render(
      view({ role: 3, options: options({ magic: true }) }),
    );
    await click('Ruil je hand');
    await click('Bram');
    await click('Ruil met Bram');
    expect(submit).toHaveBeenCalledWith({ type: 'swap', seat: 2 });
    await click('Terug');
    await click('Wissel kaarten om');
    expect(find('Wissel 0 om')?.disabled).toBe(true);
    await click('Kapel');
    await click('Slot');
    await click('Doolhof');
    await click('Slot');
    await click('Wissel 2 om');
    expect(submit).toHaveBeenLastCalledWith({ type: 'exchange', cards: ['kapel', 'doolhof'] });
  });

  it('sloopt een gebouw van een ander', async () => {
    const { click, submit } = await render(
      view({ role: 8, options: options({ destroy: { 1: ['kapel'], 2: ['kapel', 'abdij'] } }) }),
    );
    await click('Sloop een gebouw');
    await click('Abdij');
    await click('Sloop Abdij van Bram (1 goud)');
    expect(submit).toHaveBeenCalledWith({ type: 'destroy', seat: 2, card: 'abdij' });
  });

  it('laat de rollen en spelers ook in tekst zien', async () => {
    const { all, el, wait } = await render(
      view({ murdered: 7, robbed: 6, revealed: [{ role: 3, seat: 1 }] }),
    );
    expect(all('.role .sr-only').map((node) => node.textContent)).toEqual([
      'Moordenaar',
      'Dief, ligt open en doet niet mee',
      'Magier, al geroepen, Anna',
      'Koning, jouw rol',
      'Prediker',
      'Koopman, wordt bestolen',
      'Bouwmeester, vermoord',
      'Condottiere',
    ]);
    const spoken = all('.player > .sr-only').map((node) => node.textContent);
    expect(spoken[0]).toBe('Anna: goud 2, kaarten 4, gebouwen 2, heeft de kroon');
    expect(spoken[2]).toBe('Percy: goud 2, kaarten 4, gebouwen 0, Koning, aan de beurt');
    el.querySelector<HTMLButtonElement>('.player')?.click();
    await wait();
    expect(el.querySelector('dg-modal .buildings')?.textContent).toContain('Burcht (rood)');
  });

  it('zegt in het Engels op wie je wacht', async () => {
    const { message, actions } = await render(
      view({ activeSeat: 1, role: 7, options: null }),
      [1],
      'en',
    );
    expect(message()).toBe('Anna is playing as Architect.');
    expect(actions()).toEqual([]);
  });

  it('speelt de beurten van anderen na', async () => {
    const { set, message, wait, all, submit, el } = await render(
      view({ activeSeat: 1, role: null, options: null }),
      [1],
    );
    vi.useFakeTimers();
    const events = [
      START,
      { seq: 2, type: 'called', role: 5, seat: null, murdered: false },
      { seq: 3, type: 'called', role: 6, seat: 1, murdered: false },
      { seq: 4, type: 'tookGold', seat: 1, gold: 3 },
      { seq: 5, type: 'built', seat: 1, card: 'abdij' },
      { seq: 6, type: 'swapped', seat: 1, with: 0 },
    ];
    set('events', events);
    set('activeSeats', [0]);
    set('view', view({ hand: ['werf'], called: 7, role: 7 }));
    const texts = new Set<string | null | undefined>();
    let chips = 0;
    for (let i = 0; i < 80; i++) {
      await vi.advanceTimersByTimeAsync(100);
      texts.add(message());
      chips = Math.max(chips, el.querySelectorAll('.player')[0].querySelectorAll('.chip').length);
    }
    vi.useRealTimers();
    await wait();
    expect([...texts].filter(Boolean)).toEqual([
      'Prediker: niemand',
      'Koopman: Anna',
      'Anna krijgt 3 goud',
      'Anna bouwt: Abdij',
      'Anna ruilt alle kaarten met Percy',
      'Jij bent Bouwmeester. Je kunt nu niets bouwen.',
    ]);
    expect(chips).toBe(3);
    expect(all('.board > .sr-only')[0].textContent).toBe('Nieuw in je hand: Werf');
    expect(submit).not.toHaveBeenCalled();
  });

  it('laat aan het eind zien waar de punten vandaan komen', async () => {
    const score = { gold: 0, buildings: 20, colors: 3, complete: 4, treasury: 0 };
    const { all, message, el } = await render(
      view({
        activeSeat: null,
        role: null,
        options: null,
        result: {
          winners: [1],
          scores: [
            { ...score, seat: 0, complete: 2, total: 25 },
            { ...score, seat: 1, total: 27 },
          ],
        },
      }),
      [],
    );
    expect(message()).toBe('Gewonnen: Anna');
    expect(all('tbody th').map((node) => node.textContent)).toEqual(['Anna', 'Percy']);
    expect(all('thead th')).toHaveLength(5);
    expect(el.querySelector('.hand')).toBeNull();
  });
});
