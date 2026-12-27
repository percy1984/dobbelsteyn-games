import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { PandaPlayer, PandaView, edgeLine, isWet, parseGoal } from './garden';
import { Pandatuin } from './pandatuin';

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

const player = (seat: number, overrides: Partial<PandaPlayer> = {}): PandaPlayer => ({
  seat,
  goals: 3,
  done: [],
  points: 0,
  eaten: { green: 0, yellow: 0, pink: 0 },
  channels: 0,
  improvements: { watershed: 0, fertilizer: 0, enclosure: 0 },
  ...overrides,
});

type Options = NonNullable<PandaView['options']>;
type Turn = NonNullable<PandaView['turn']>;
const options = (overrides: Partial<Options> = {}): Options => ({
  actions: ['plots', 'channel', 'gardener', 'panda', 'goal'],
  end: false,
  weather: [],
  rain: [],
  storm: [],
  drawn: [],
  spots: [],
  gardener: ['1,0', '0,1'],
  panda: ['1,0', '0,1'],
  edges: [],
  improve: [],
  ...overrides,
});
const turn = (overrides: Partial<Turn> = {}): Turn => ({
  seat: 0,
  weather: null,
  need: null,
  left: 2,
  used: [],
  ...overrides,
});

const view = (overrides: Partial<PandaView> = {}): PandaView => ({
  plots: [
    { at: '1,0', color: 'green', bamboo: 2, improvement: null },
    { at: '0,1', color: 'pink', bamboo: 0, improvement: null },
    { at: '1,1', color: 'yellow', bamboo: 0, improvement: 'enclosure' },
  ],
  channels: [],
  gardener: '0,0',
  panda: '1,0',
  deck: 24,
  stock: {
    channels: 20,
    improvements: { watershed: 3, fertilizer: 0, enclosure: 2 },
    goals: { plots: 13, garden: 0, panda: 12 },
  },
  goal: 9,
  lastRound: false,
  players: [player(0), player(1)],
  hand: [
    { goal: 'plots-diamond-green-pink', points: 5, reached: false },
    { goal: 'panda-green-1', points: 2, reached: true },
  ],
  turn: turn(),
  options: options(),
  result: null,
  ...overrides,
});

const START = { seq: 1, type: 'started', seat: 0 };

async function render(state: PandaView | undefined, active = [0], lang: 'nl' | 'en' = 'nl') {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang(lang);
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Pandatuin);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', seats);
  set('mySeatNo', 0);
  set('activeSeats', active);
  set('events', [START]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  document.body.append(el);
  const all = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
  const find = (text: string) =>
    all('.board button').find((node) => node.textContent?.includes(text)) as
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
    /** Kiest een plek op de kaart; `label` is een deel van de naam. */
    pick: async (label: string) => {
      all('.target')
        .find((node) => node.getAttribute('aria-label')?.includes(label))
        ?.dispatchEvent(new MouseEvent('click'));
      await fixture.whenStable();
    },
    message: () => el.querySelector('.message')?.textContent,
    moves: () => submit.mock.calls.map(([move]) => move),
  };
}

describe('Pandatuin', () => {
  afterEach(() => vi.useRealTimers());

  it('leest de opdrachten uit hun naam', () => {
    expect(parseGoal('plots-diamond-green-pink')).toMatchObject({
      cells: [{ color: 'green' }, { color: 'green' }, { color: 'pink' }, { color: 'pink' }],
    });
    expect(parseGoal('garden-pink-many')).toMatchObject({ count: 2, height: 3 });
    expect(parseGoal('garden-green-none')).toMatchObject({ height: 4, improvement: 'none' });
    expect(parseGoal('panda-all-2')).toMatchObject({ eats: ['green', 'yellow', 'pink'] });
  });

  it('weet waar water is en waar een kanaal ligt', () => {
    const plot = { at: '1,1', color: 'green', bamboo: 0, improvement: null } as const;
    expect(isWet(plot, [])).toBe(false);
    expect(isWet(plot, ['1,0|1,1'])).toBe(true);
    expect(isWet({ ...plot, improvement: 'watershed' }, [])).toBe(true);
    expect(isWet({ ...plot, at: '-1,1' }, [])).toBe(true);
    // Tussen twee percelen naast elkaar staat de lijn rechtop, precies een zijde lang.
    const line = edgeLine('0,0|1,0');
    expect(line.x1).toBeCloseTo(line.x2);
    expect(Math.abs(line.y1 - line.y2)).toBeCloseTo(50);
  });

  it('toont niets zonder stand', async () => {
    expect((await render(undefined)).el.querySelector('.game')).toBeNull();
  });

  it('doet een actie zonder verdere keuze meteen', async () => {
    const { click, moves, message, find, set, wait } = await render(view());
    expect(message()).toBe('Jij bent aan de beurt. Acties over: 2, elke keer een andere.');
    await click('Perceel');
    await click('Kanaal');
    expect(moves()).toEqual([{ type: 'plots' }, { type: 'channel' }]);
    set('view', view({ options: options({ actions: ['goal'] }), turn: turn({ weather: 'wind' }) }));
    await wait();
    expect(find('Tuinier')?.disabled).toBe(true);
    expect(message()).toContain('Twee keer dezelfde mag');
  });

  it('stuurt de tuinier en de panda via de kaart', async () => {
    const state = view();
    const { click, pick, moves, all, find, set, wait } = await render(state);
    expect(all('.target')).toHaveLength(0);
    await click('Tuinier');
    expect(all('.target').map((node) => node.getAttribute('aria-label'))).toEqual([
      'groen, bamboe 2, 1 naar rechts',
      'roze, bamboe 0, 1 omlaag, 0,5 naar rechts',
    ]);
    expect(find('Tuinier hierheen')?.disabled).toBe(true);
    await pick('groen');
    // Een nieuw antwoord met dezelfde stand laat je keuze staan.
    set('view', { ...state });
    await wait();
    await click('Tuinier hierheen');
    await click('Terug');
    await click('Panda');
    await pick('roze');
    await click('Panda hierheen');
    expect(moves()).toEqual([
      { type: 'gardener', to: '1,0' },
      { type: 'panda', to: '0,1' },
    ]);
  });

  it('kiest met het toetsenbord een plek op de kaart', async () => {
    const { click, all, wait } = await render(view());
    await click('Tuinier');
    all('.target')[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await wait();
    expect(all('.target').map((node) => node.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
  });

  it('legt een getrokken perceel op een plek', async () => {
    const { click, pick, moves, find, message, all } = await render(
      view({
        turn: turn({ need: 'place', left: 1, used: ['plots'] }),
        options: options({
          actions: [],
          drawn: [
            { color: 'green', improvement: null },
            { color: 'yellow', improvement: 'fertilizer' },
          ],
          spots: ['-1,0', '1,-1'],
        }),
      }),
    );
    expect(message()).toBe('Kies een perceel en een plek op de kaart.');
    expect(all('.target')).toHaveLength(2);
    await click('geel, Mest');
    expect(find('Leg perceel neer')?.disabled).toBe(true);
    await pick('1 naar links');
    await click('Leg perceel neer');
    expect(moves()).toEqual([{ type: 'place', plot: 1, to: '-1,0' }]);
  });

  it('laat je bij elk weer kiezen wat er moet', async () => {
    const { click, pick, moves, set, wait, find } = await render(
      view({
        turn: turn({ need: 'choice', weather: 'choice' }),
        options: options({ actions: [], weather: ['sun', 'storm'] }),
      }),
    );
    await click('Onweer');
    await click('Dit weer');
    set(
      'view',
      view({
        turn: turn({ need: 'clouds', weather: 'clouds' }),
        options: options({ actions: [] }),
      }),
    );
    await wait();
    expect(find('Mest')).toBeUndefined();
    await click('Hek (2)');
    await click('Pak deze verbetering');
    set(
      'view',
      view({
        turn: turn({ need: 'rain', weather: 'rain' }),
        options: options({ actions: [], rain: ['1,0'] }),
      }),
    );
    await wait();
    // Eerst inleveren mag: door de regen kan een gehaalde opdracht verdwijnen.
    await click('twee keer groen');
    await click('Lever in (2 punten)');
    await pick('groen');
    await click('Laat hier groeien');
    set(
      'view',
      view({
        turn: turn({ need: 'storm', weather: 'storm' }),
        options: options({ actions: [], storm: ['0,1', '1,1'] }),
      }),
    );
    await wait();
    await pick('geel, Hek');
    await click('Panda hierheen');
    expect(moves()).toEqual([
      { type: 'choice', weather: 'storm' },
      { type: 'clouds', improvement: 'enclosure' },
      { type: 'complete', goal: 'panda-green-1' },
      { type: 'rain', to: '1,0' },
      { type: 'storm', to: '1,1' },
    ]);
  });

  it('legt kanalen en verbeteringen uit je voorraad', async () => {
    const { click, pick, moves, all } = await render(
      view({
        players: [
          player(0, { channels: 2, improvements: { watershed: 0, fertilizer: 1, enclosure: 0 } }),
          player(1),
        ],
        options: options({ actions: [], end: true, edges: ['0,1|1,0'], improve: ['0,1'] }),
      }),
    );
    await click('Kanaal leggen (2)');
    expect(all('.target')[0].getAttribute('aria-label')).toContain('Tussen roze');
    await pick('Tussen');
    await click('Leg kanaal');
    await click('Terug');
    await click('Verbetering leggen');
    // De enige soort staat al klaar.
    await pick('roze');
    await click('Leg verbetering');
    await click('Terug');
    await click('Beurt klaar');
    expect(moves()).toEqual([
      { type: 'dig', to: '0,1|1,0' },
      { type: 'improve', improvement: 'fertilizer', to: '0,1' },
      { type: 'endTurn' },
    ]);
  });

  it('trekt een opdracht en levert een gehaalde in', async () => {
    const { click, moves, message, find } = await render(view());
    await click('Opdracht');
    expect(find('Tuinier (0)')).toBeUndefined();
    await click('Panda (12)');
    await click('Trek opdracht');
    await click('Terug');
    await click('Ruit met water');
    expect(message()).toBe(
      'Ruit met water: twee percelen groen naast elkaar, en eronder, een half perceel naar rechts, twee percelen roze. Draaien mag.',
    );
    expect(find('Lever in')).toBeUndefined();
    await click('twee keer groen');
    expect(message()).toBe('Laat de panda twee keer groen eten. Gehaald!');
    await click('Lever in (2 punten)');
    expect(moves()).toEqual([
      { type: 'goal', kind: 'panda' },
      { type: 'complete', goal: 'panda-green-1' },
    ]);
  });

  it('vertelt de kaart en de spelers in woorden', async () => {
    const { el, all, wait } = await render(
      view({
        channels: ['1,0|1,1'],
        players: [player(0), player(1, { done: ['panda-all-1'], points: 5, channels: 1 })],
      }),
    );
    expect(all('ul.sr-only li').map((node) => node.textContent)).toEqual([
      'Vijver, de tuinier staat hier',
      'groen, bamboe 2, 1 naar rechts, met water, de panda staat hier',
      'roze, bamboe 0, 1 omlaag, 0,5 naar rechts, met water',
      'geel, Hek, bamboe 0, 1 omlaag, 1,5 naar rechts, met water',
      'Kanaal tussen 1 naar rechts en 1 omlaag, 1,5 naar rechts',
    ]);
    expect(all('.player .sr-only')[1].textContent).toBe(
      'Anna: opdrachten 1, punten 5, bamboe groen 0, geel 0, roze 0',
    );
    el.querySelectorAll<HTMLButtonElement>('.player')[1].click();
    await wait();
    const detail = el.querySelector('dg-modal')?.textContent;
    expect(detail).toContain('Kanalen: 1');
    expect(detail).toContain('Laat de panda groen, geel en roze eten.');
  });

  it('zoomt in en uit', async () => {
    const { el, wait } = await render(view());
    const width = () => el.querySelector<SVGElement>('.view svg')?.style.width;
    expect(width()).toBe('100%');
    el.querySelector<HTMLButtonElement>('[aria-label="Inzoomen"]')?.click();
    await wait();
    expect(width()).toBe('150%');
    const zoomOut = el.querySelector<HTMLButtonElement>('[aria-label="Uitzoomen"]');
    zoomOut?.focus();
    expect(el.querySelector('.view')?.getAttribute('tabindex')).toBe('0');
    el.querySelector<HTMLButtonElement>('[aria-label="Uitzoomen"]')?.click();
    await wait();
    expect(width()).toBe('100%');
    // De knop waar je op stond is weg: de focus gaat naar de andere.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Inzoomen');
  });

  it('speelt de beurt van een ander na', async () => {
    const before = view({ turn: turn({ seat: 1 }), options: null });
    const { set, message, wait, el } = await render(before, [1], 'en');
    expect(message()).toBe('Anna is playing.');
    vi.useFakeTimers();
    set('events', [
      START,
      { seq: 2, type: 'turn', seat: 1, weather: 'rain' },
      { seq: 3, type: 'rain', seat: 1, to: '1,0', heights: [{ at: '1,0', bamboo: 3 }] },
      {
        seq: 4,
        type: 'panda',
        seat: 1,
        to: '1,0',
        ate: 'green',
        heights: [{ at: '1,0', bamboo: 2 }],
      },
      {
        seq: 5,
        type: 'placed',
        seat: 1,
        to: '-1,0',
        color: 'pink',
        improvement: null,
        heights: [{ at: '-1,0', bamboo: 1 }],
      },
      { seq: 6, type: 'completed', seat: 1, goal: 'panda-green-2', points: 2 },
      { seq: 7, type: 'turn', seat: 0, weather: null },
    ]);
    set('activeSeats', [0]);
    set('view', view());
    const texts = new Set<string | null | undefined>();
    let highest = 0;
    let plots = 0;
    for (let i = 0; i < 90; i++) {
      await vi.advanceTimersByTimeAsync(100);
      texts.add(message());
      highest = Math.max(highest, el.querySelectorAll('.plot--green .stalk').length);
      plots = Math.max(plots, el.querySelectorAll('.plot').length);
    }
    vi.useRealTimers();
    await wait();
    expect([...texts].filter(Boolean)).toEqual([
      'Anna to play. Weather: Rain',
      'Anna lets the rain grow bamboo',
      'The panda eats green for Anna',
      'Anna places a plot: pink',
      'Anna completes an objective (2): Let the panda eat green twice.',
      'Percy to play',
      'Your turn. Actions left: 2, a different one each time.',
    ]);
    expect([highest, plots]).toEqual([3, 4]);
  });

  it('laat aan het eind zien waar de punten vandaan komen', async () => {
    const { all, message, el } = await render(
      view({
        turn: null,
        options: null,
        result: {
          winners: [1],
          scores: [
            { seat: 0, plots: 3, garden: 5, panda: 2, bonus: 2, total: 12 },
            { seat: 1, plots: 4, garden: 0, panda: 8, bonus: 0, total: 12 },
          ],
        },
      }),
      [],
    );
    expect(message()).toBe('Gewonnen: Anna');
    expect(all('tbody th').map((node) => node.textContent)).toEqual(['Anna', 'Percy']);
    expect(el.querySelector('.hand')).toBeNull();
  });
});
