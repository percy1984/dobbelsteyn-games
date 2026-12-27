import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Canasta, CanastaView } from './canasta';
import { canastaKind, isMeld, mergeGroups, valueOf, without } from './canasta-rules';

const seats = (count: number): SeatView[] =>
  ['Percy', 'Anna', 'Bram', 'Cas'].slice(0, count).map((name, seatNo) => ({
    seatNo,
    kind: 'human',
    name,
    isCreator: seatNo === 0,
    isPromoted: false,
    botLevel: null,
    isAway: false,
    isReady: true,
  }));

const side = (overrides: Partial<CanastaView['sides'][number]> = {}) => ({
  total: 0,
  melds: [],
  redThrees: 0,
  redPoints: 0,
  minimum: 60,
  ...overrides,
});
const KINGS = { rank: 'K', cards: ['SK', 'HK', 'DK'] };

function view(overrides: Partial<CanastaView> = {}): CanastaView {
  return {
    variant: '1v1',
    round: 1,
    phase: 'play',
    settings: { target: '5000' },
    turnSeat: 0,
    stock: 80,
    pile: { top: 'C9', reachable: 2, blocked: 0, barrier: null, frozen: false },
    players: [
      { seat: 0, side: 0, cards: 6 },
      { seat: 1, side: 1, cards: 13 },
    ],
    sides: [side(), side()],
    hand: ['H3', 'S5', 'SQ', 'HQ', 'DQ', 'H2', 'XX'],
    takeOptions: [],
    redPlayed: false,
    canAsk: false,
    answer: null,
    last: false,
    ...overrides,
  };
}

/** De naam van een kaart- of combinatieknop voor schermlezers. */
const name = (node: Element) => node.querySelector('.sr-only')?.textContent?.trim();

const START = { seq: 1, type: 'dealt', round: 1, starter: 0, pile: ['C9'] };

async function render(state: CanastaView | undefined, active = [0], lang: 'nl' | 'en' = 'nl') {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GamePlayback, provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18n).setLang(lang);
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Canasta);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', seats(state?.players.length ?? 2));
  set('mySeatNo', 0);
  set('activeSeats', active);
  set('events', [START]);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const all = (selector: string) => [...el.querySelectorAll<HTMLButtonElement>(selector)];
  const button = (label: string) =>
    all('button').find((node) => node.textContent?.trim().includes(label));
  return {
    el,
    all,
    button,
    submit,
    fixture,
    set,
    message: () => el.querySelector('.message')?.textContent?.trim(),
    labels: () => all('.pile').map(name),
    tap: async (label: string, times = 1) => {
      for (let i = 0; i < times; i++) {
        all('.pile')
          .find((node) => name(node)?.startsWith(label))!
          .click();
        await fixture.whenStable();
      }
    },
    press: async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    },
    play: (next: CanastaView, ...events: object[]) => {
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

describe('regels van Canasta', () => {
  it('kent waarden, combinaties en canasta’s', () => {
    expect(valueOf(['XX', 'HA', 'S2', 'CK', 'D8', 'S7', 'H3'])).toBe(120);
    expect(isMeld('K', ['SK', 'HK', 'XX'])).toBe(true);
    expect(isMeld('K', ['SK', 'XX', 'S2'])).toBe(false);
    expect(isMeld('K', ['SK', 'HK', 'XX', 'XX', 'S2', 'S2'])).toBe(false);
    expect(isMeld('3', ['S3', 'S3', 'C3'])).toBe(true);
    expect(isMeld('3', ['H3', 'S3', 'C3'])).toBe(false);
    const seven = ['S4', 'H4', 'D4', 'C4', 'S4', 'H4'];
    expect([
      canastaKind(seven),
      canastaKind([...seven, 'D4']),
      canastaKind([...seven, 'S2']),
    ]).toEqual([null, 'natural', 'mixed']);
    expect(mergeGroups([KINGS], [{ rank: 'K', cards: ['CK'] }])[0].cards).toHaveLength(4);
    expect(without(['SK', 'SK', 'HK'], ['SK'])).toEqual(['SK', 'HK']);
  });
});

describe('Canasta', () => {
  afterEach(() => vi.useRealTimers());

  it('stapelt de hand per rang en houdt rode drieën apart', async () => {
    const { labels, all } = await render(view());
    expect(labels()).toEqual([
      'rode drie, aantal: 1',
      '5, aantal: 1',
      'vrouw, aantal: 3',
      '2, aantal: 1',
      'joker, aantal: 1',
    ]);
    // De rode drie heeft een eigen knop.
    expect(all('.pile')[0].disabled).toBe(true);
  });

  it('kiest met elke tik een kaart meer, en daarna weer nul', async () => {
    const { tap, labels } = await render(view());
    await tap('vrouw', 2);
    expect(labels()[2]).toBe('vrouw, 2 van 3 gekozen');
    await tap('vrouw', 2);
    expect(labels()[2]).toBe('vrouw, aantal: 3');
  });

  it('legt klaar tot het minimum gehaald is, en legt dan alles in een zet neer', async () => {
    const hand = ['S5', 'H7', 'SK', 'HK', 'DK', 'SQ', 'HQ', 'DQ'];
    const { tap, press, submit, el, button, labels } = await render(view({ hand }));
    await tap('heer', 3);
    expect(button('Klaarleggen')!.disabled).toBe(false);
    await press('Klaarleggen');
    expect(submit).not.toHaveBeenCalled();
    expect(el.querySelector('.meta')?.textContent).toContain('30 van 60 punten');
    expect(labels()).not.toContain('heer, aantal: 3');

    await tap('vrouw', 3);
    await press('Neerleggen');
    expect(submit).toHaveBeenCalledWith({
      type: 'meld',
      groups: [KINGS, { rank: 'Q', cards: ['SQ', 'HQ', 'DQ'] }],
    });
  });

  it('kan klaargelegde combinaties terugnemen', async () => {
    const { tap, press, labels, button } = await render(
      view({ hand: ['S5', 'S6', 'SK', 'HK', 'DK'] }),
    );
    await tap('heer', 3);
    await press('Klaarleggen');
    await press('Terug in de hand');
    expect(labels()).toContain('heer, aantal: 3');
    expect(button('Terug in de hand')).toBeUndefined();
  });

  it('legt een wilde kaart aan bij de combinatie die je aantikt', async () => {
    const { tap, all, submit, message } = await render(
      view({ sides: [side({ melds: [KINGS] }), side()] }),
    );
    expect(all('.side--mine .meld')[0].disabled).toBe(true);
    await tap('joker');
    expect(message()).toContain('Tik op de combinatie');
    const meld = all('.side--mine .meld')[0];
    expect(name(meld)).toBe('heer: kaarten 3, wild 0');
    meld.click();
    expect(submit).toHaveBeenCalledWith({ type: 'meld', groups: [{ rank: 'K', cards: ['XX'] }] });
  });

  it('legt uit waarom neerleggen niet kan', async () => {
    const opened = { sides: [side({ melds: [KINGS] }), side()] };
    const { tap, message, button, set, fixture } = await render(view(opened));
    await tap('vrouw', 2);
    expect(message()).toContain('minstens 3 kaarten');
    expect(button('Neerleggen')!.disabled).toBe(true);
    await tap('5');
    await tap('joker');
    expect(message()).toContain('maar een rang');

    set('view', view({ ...opened, hand: ['S5', 'SQ', 'HQ', 'DQ'] }));
    await fixture.whenStable();
    await tap('vrouw', 3);
    expect(message()).toContain('Houd twee kaarten over');
  });

  it('gooit een gekozen kaart weg, en gaat alleen uit met een canasta', async () => {
    const { tap, press, submit, button, set, fixture } = await render(view());
    expect(button('Weggooien')!.disabled).toBe(true);
    await tap('5');
    await press('Weggooien');
    expect(submit).toHaveBeenCalledWith({ type: 'discard', card: 'S5' });

    const canasta = { rank: '4', cards: ['S4', 'H4', 'D4', 'C4', 'S4', 'H4', 'D4'] };
    set('view', view({ hand: ['S5'], sides: [side({ melds: [KINGS] }), side()] }));
    await fixture.whenStable();
    await tap('5');
    expect(button('Weggooien en uit')!.disabled).toBe(true);
    set('view', view({ hand: ['S6'], sides: [side({ melds: [canasta] }), side()] }));
    await fixture.whenStable();
    await tap('6');
    expect(button('Weggooien en uit')!.disabled).toBe(false);
  });

  it('speelt een rode drie, en sluit de beurt daarna af zonder weg te gooien', async () => {
    const { press, submit, button, set, fixture } = await render(view());
    await press('Rode drie');
    expect(submit).toHaveBeenCalledWith({ type: 'playRedThree', card: 'H3' });
    set('view', view({ redPlayed: true, hand: ['S5', 'S6'] }));
    await fixture.whenStable();
    expect(button('Weggooien')).toBeUndefined();
    await press('Beurt klaar');
    expect(submit).toHaveBeenLastCalledWith({ type: 'endTurn' });
  });

  it('pakt de stapel pas als er genoeg klaarligt', async () => {
    const { tap, press, submit, button, message } = await render(
      view({
        phase: 'draw',
        hand: ['S5', 'S9', 'H9', 'SA', 'HA', 'DA'],
        takeOptions: [['S9', 'H9']],
      }),
    );
    expect(button('Pak 2 kaarten')).toBeDefined();
    expect(button('Pak de stapel (2)')!.disabled).toBe(true);
    expect(message()).toContain('eerst meer combinaties klaarleggen');
    await tap('aas', 3);
    await press('Klaarleggen');
    await press('Pak de stapel (2)');
    expect(submit).toHaveBeenCalledWith({
      type: 'takePile',
      cards: ['S9', 'H9'],
      groups: [{ rank: 'A', cards: ['SA', 'HA', 'DA'] }],
    });
  });

  it('legt een wilde kaart klaar bij de combinatie met de bovenste kaart', async () => {
    const { tap, press, submit, all, button } = await render(
      view({ phase: 'draw', hand: ['S5', 'S6', 'S9', 'H9', 'XX'], takeOptions: [['S9', 'H9']] }),
    );
    await tap('joker');
    await press('Klaarleggen');
    expect(name(all('.side--mine .meld')[0])).toBe('9: klaargelegd, kaarten 4, wild 1');
    expect(button('Pak de stapel (2)')!.disabled).toBe(false);
    await press('Pak de stapel (2)');
    expect(submit).toHaveBeenCalledWith({
      type: 'takePile',
      cards: ['S9', 'H9'],
      groups: [{ rank: '9', cards: ['XX'] }],
    });
  });

  it('pakt de stapel met een kaart over alleen als uitgaan dan kan', async () => {
    const canasta = { rank: '4', cards: ['S4', 'H4', 'D4', 'C4', 'S4', 'H4', 'D4'] };
    const state = (melds: { rank: string; cards: string[] }[], stock = 5) =>
      view({
        phase: 'draw',
        hand: ['S9', 'H9'],
        takeOptions: [['S9', 'H9']],
        stock,
        pile: { top: 'C9', reachable: 1, blocked: 0, barrier: null, frozen: false },
        sides: [side({ melds }), side()],
      });
    const { button, set, fixture, message } = await render(state([canasta]));
    expect(button('Pak de stapel (1)')!.disabled).toBe(false);
    set('view', state([KINGS]));
    await fixture.whenStable();
    expect(button('Pak de stapel (1)')!.disabled).toBe(true);
    expect(message()).toContain('Houd twee kaarten over');
    set('view', state([canasta], 0));
    await fixture.whenStable();
    expect(button('Pak de stapel (1)')!.disabled).toBe(true);
  });

  it('laat de partner antwoorden', async () => {
    const state = view({
      variant: '2v2',
      phase: 'answer',
      turnSeat: 0,
      players: [0, 1, 2, 3].map((seat) => ({ seat, side: seat % 2, cards: 5 })),
    });
    const { message, press, submit, el } = await render(state);
    expect(message()).toBe('Bram vraagt: mag ik uitgaan?');
    await press('Nee');
    expect(submit).toHaveBeenCalledWith({ type: 'answerOut', yes: false });
    expect(el.querySelector('.side--mine')?.getAttribute('aria-label')).toBe('Percy + Bram');
  });

  it('toont de rode drie als barrière met wat eronder vastligt', async () => {
    const { el, all } = await render(
      view({
        pile: { top: 'C9', reachable: 1, blocked: 4, barrier: 'D3', frozen: false },
      }),
    );
    expect(el.querySelector('.stack__barrier')).not.toBeNull();
    expect(all('.stack__count')[1].textContent?.trim()).toBe('stapel: 1, 4 vast');
  });

  it('speelt een beurt af en toont daarna de telling tot je verder gaat', async () => {
    const before = view({ phase: 'draw', turnSeat: 1, hand: ['S5', 'S6'] });
    const { play, advance, message, el, button, fixture, labels } = await render(before, [1]);
    const score = {
      cards: 30,
      canastas: 500,
      redThrees: 0,
      out: 100,
      hand: 0,
      round: 630,
      total: 630,
    };
    play(
      view({ round: 2, phase: 'draw', turnSeat: 1, hand: ['SK', 'HK'] }),
      { type: 'drew', seat: 1, count: 2 },
      { type: 'melded', seat: 1, groups: [KINGS] },
      { type: 'discarded', seat: 1, card: 'S7' },
      {
        type: 'roundEnded',
        round: 1,
        out: 1,
        hands: [],
        scores: [
          { ...score, seats: [0], total: -10, round: -10 },
          { ...score, seats: [1] },
        ],
      },
      { type: 'dealt', round: 2, starter: 1, pile: ['H3', 'S9'] },
    );
    expect(message()).toBe('Anna pakt 2 kaarten.');
    // De nieuwe hand is nog niet te zien.
    expect(labels()).toEqual([]);
    await advance(600);
    expect(message()).toBe('Anna legt neer: 3 × heer.');
    expect(el.querySelector('.side:not(.side--mine) .meld')?.textContent).toContain('heer');
    await advance(1100);
    expect(message()).toBe('Anna gooit weg: schoppen 7.');
    await advance(900);
    expect(message()).toBe('Anna is uit.');
    expect(el.querySelector('dg-canasta-summary')?.textContent).toContain('630');
    await advance(60000);
    button('Volgende ronde')!.click();
    await advance(0);
    fixture.detectChanges();
    expect(message()).toBe('Anna begint.');
    await advance(700);
    expect(labels()).toEqual(['heer, aantal: 2']);
  });

  it('houdt je keuze vast als er alleen een nieuwe poll binnenkomt', async () => {
    const { tap, set, fixture, labels } = await render(view());
    await tap('vrouw', 2);
    set('view', view());
    await fixture.whenStable();
    expect(labels()[2]).toBe('vrouw, 2 van 3 gekozen');
  });

  it('toont na afloop de laatste telling, ook na herladen', async () => {
    const { el, set, fixture, button } = await render(undefined, []);
    expect(el.textContent).toBe('');
    const scores = [0, 1].map((seat) => ({
      seats: [seat],
      cards: 1,
      canastas: 2,
      redThrees: 3,
      out: 4,
      hand: 5,
      round: 6,
      total: 5100 + seat,
    }));
    TestBed.resetTestingModule();
    void set;
    void fixture;
    const over = await render(view({ phase: 'over', turnSeat: null }), []);
    over.set('events', [{ seq: 1, type: 'roundEnded', round: 1, out: null, hands: [], scores }]);
    await over.fixture.whenStable();
    expect(over.el.textContent).toContain('5101');
    expect(over.message()).toContain('Niemand ging uit');
    expect(button('Volgende ronde')).toBeUndefined();
  });

  it('opent de uitleg en noemt wie er aan de beurt is', async () => {
    const { el, message, press } = await render(view({ turnSeat: 1 }), [1]);
    expect(message()).toBe('Anna is aan de beurt');
    await press('Hoe werkt het?');
    expect(el.querySelector('dialog')?.hasAttribute('open')).toBe(true);
  });

  it('werkt ook in het Engels', async () => {
    const { message, button } = await render(view(), [0], 'en');
    expect(message()).toBe('Your turn: meld cards, or discard one.');
    expect(button('Discard')).toBeDefined();
  });
});
