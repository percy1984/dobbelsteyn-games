import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GameLog } from '../../core/games/game-log';
import { GamePlayback } from '../../core/games/game-playback';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { CardPreferences } from '../cards/card-preferences';
import { PlayingCard } from '../cards/playing-card';
import { Canasta, CanastaView } from './canasta';
import { CanastaMeld } from './canasta-meld';
import { canastaKind, isMeld, mergeGroups, sortMelds, valueOf, without } from './canasta-rules';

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
    wildOptions: [],
    redPlayed: false,
    canAsk: false,
    answer: null,
    last: false,
    shuffled: false,
    ...overrides,
  };
}

/** De naam van een kaart- of combinatieknop voor schermlezers. */
const name = (node: Element) => node.querySelector('.sr-only')?.textContent?.trim();

const need = (el: HTMLElement) => el.querySelector('dg-canasta-need')?.textContent?.trim();

const START = { seq: 1, time: 1000, type: 'dealt', round: 1, starter: 0, pile: ['C9'] };

async function render(state: CanastaView | undefined, active = [0], lang: 'nl' | 'en' = 'nl') {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [GameLog, GamePlayback, provideHttpClient(), provideHttpClientTesting()],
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
    labels: () => all('.hand button').map(name),
    tap: async (label: string, times = 1) => {
      for (let i = 0; i < times; i++) {
        all('.hand button')
          .find((node) => name(node)?.includes(label) && !node.matches('[aria-pressed=true]'))!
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
    // Altijd meer echte kaarten dan wilde.
    expect(isMeld('K', ['SK', 'HK', 'XX', 'S2'])).toBe(false);
    expect(isMeld('7', ['S7', 'H7', 'D7', 'XX', 'S2'])).toBe(true);
    expect(isMeld('7', ['S7', 'H7', 'D7', 'XX', 'S2', 'H2'])).toBe(false);
    expect(isMeld('K', ['SK', 'HK', 'XX', 'XX', 'S2', 'S2'])).toBe(false);
    expect(isMeld('3', ['S3', 'S3', 'C3'])).toBe(true);
    expect(isMeld('3', ['H3', 'S3', 'C3'])).toBe(false);
    // Na het schudden zijn drieën gewone kaarten.
    expect(isMeld('3', ['H3', 'S3', 'XX'], true)).toBe(true);
    expect(
      sortMelds(['A', '3', 'T', '9', 'K'].map((rank) => ({ rank }))).map((m) => m.rank),
    ).toEqual(['3', '9', 'T', 'K', 'A']);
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

  it('toont de hand als waaier, met elke kaart apart', async () => {
    const { labels, all } = await render(view());
    expect(labels()).toEqual([
      'harten 3',
      'schoppen 5',
      'schoppen vrouw',
      'harten vrouw',
      'ruiten vrouw',
      'harten 2',
      'joker',
    ]);
    // De rode drie heeft een eigen knop.
    expect(all('.hand button')[0].disabled).toBe(true);
  });

  it('kiest een kaart met een tik en laat hem met de volgende weer los', async () => {
    const { all, fixture } = await render(view({ hand: ['S5', 'SQ', 'SQ', 'HQ'] }));
    const pressed = () => all('.hand button').map((node) => node.getAttribute('aria-pressed'));
    // Twee dezelfde kaarten zijn los van elkaar te kiezen.
    all('.hand button')[2].click();
    await fixture.whenStable();
    expect(pressed()).toEqual(['false', 'false', 'true', 'false']);
    all('.hand button')[2].click();
    await fixture.whenStable();
    expect(pressed()).toEqual(['false', 'false', 'false', 'false']);
  });

  it('zet de dichte hand van elke andere speler in de kop van het speelveld', async () => {
    const { el } = await render(
      view({
        variant: '2v2',
        turnSeat: 1,
        players: [0, 1, 2, 3].map((seat) => ({ seat, side: seat % 2, cards: 10 + seat })),
      }),
      [1],
    );
    const [theirs, ours] = [...el.querySelectorAll('.side')];
    const hands = (field: Element) =>
      [...field.querySelectorAll('dg-card-back-fan')].map((fan) => [
        fan.getAttribute('data-spot'),
        fan.querySelectorAll('.back').length,
      ]);
    expect(hands(theirs)).toEqual([
      ['seat-1', 11],
      ['seat-3', 13],
    ]);
    // Je eigen hand ligt al open onderaan.
    expect(hands(ours)).toEqual([['seat-2', 12]]);
    expect(ours.textContent).toContain('Ons speelveld');
    expect(theirs.classList).toContain('side--turn');
    expect(theirs.querySelector('.player--turn')?.textContent).toContain('Anna');
  });

  it('legt klaar tot het minimum gehaald is, en legt dan alles in een zet neer', async () => {
    const hand = ['S5', 'H7', 'SK', 'HK', 'DK', 'SQ', 'HQ', 'DQ'];
    const { tap, press, submit, el, button, labels } = await render(view({ hand }));
    await tap('heer', 3);
    expect(button('Klaarleggen')!.disabled).toBe(false);
    await press('Klaarleggen');
    expect(submit).not.toHaveBeenCalled();
    expect(need(el)).toBe('Klaargelegd: 30 van 60 punten, nog 30 nodig');
    expect(labels()).not.toContain('schoppen heer');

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
    expect(labels()).toContain('schoppen heer');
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
    await tap(' 5');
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
    await tap(' 5');
    await press('Weggooien');
    expect(submit).toHaveBeenCalledWith({ type: 'discard', card: 'S5' });

    const canasta = { rank: '4', cards: ['S4', 'H4', 'D4', 'C4', 'S4', 'H4', 'D4'] };
    set('view', view({ hand: ['S5'], sides: [side({ melds: [KINGS] }), side()] }));
    await fixture.whenStable();
    await tap(' 5');
    expect(button('Weggooien en uit')!.disabled).toBe(true);
    set('view', view({ hand: ['S6'], sides: [side({ melds: [canasta] }), side()] }));
    await fixture.whenStable();
    await tap(' 6');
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
    expect(message()).toContain('eerst genoeg punten uit je hand klaarleggen');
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
      canastas: 700,
      redThrees: 0,
      out: 100,
      hand: 0,
      round: 830,
      total: 830,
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
        hands: [
          { seat: 1, cards: [] },
          { seat: 0, cards: ['S5', 'S6'] },
        ],
        scores: [
          { ...score, seats: [0], total: -10, round: -10 },
          { ...score, seats: [1] },
        ],
      },
      { type: 'dealt', round: 2, starter: 1, pile: ['H3', 'S9'] },
    );
    expect(message()).toBe('Anna pakt 2 kaarten.');
    // De nieuwe hand is nog niet te zien; de oude blijft tot er gedeeld is.
    expect(labels()).toEqual(['schoppen 5', 'schoppen 6']);
    expect(el.querySelector('.side--acting .side__act')?.textContent).toBe('Anna pakt 2 kaarten.');
    expect(el.querySelector('.stack__card--active')?.getAttribute('data-spot')).toBe('stock');
    await advance(1500);
    expect(message()).toBe('Anna legt neer: 3 × heer.');
    expect(el.querySelector('.side:not(.side--mine) .meld')?.textContent).toContain('heer');
    await advance(2200);
    expect(message()).toBe('Anna gooit weg: schoppen 7.');
    await advance(1700);
    // Eerst drie tellen ieders kaarten, met wie er uit is; dan de punten.
    expect(el.querySelector('dg-canasta-summary')).toBeNull();
    expect(el.querySelector('.headline--out')?.textContent?.trim()).toBe('Anna is uit.');
    expect(el.querySelector('.hand--out')?.textContent).toContain('Uit!');
    expect(el.querySelector('dg-open-hands')?.textContent).toContain('schoppen 5, schoppen 6');
    await advance(2900);
    expect(el.querySelector('dg-open-hands')).not.toBeNull();
    await advance(200);
    expect(message()).toBe('Anna is uit.');
    expect(el.querySelector('dg-canasta-summary')?.textContent).toContain('830');
    // Heen en weer, en vanaf de kaarten verder.
    button('Bekijk de kaarten')!.click();
    await advance(60000);
    expect(el.querySelector('dg-open-hands')).not.toBeNull();
    button('Bekijk de punten')!.click();
    await advance(0);
    expect(el.querySelector('dg-canasta-summary')).not.toBeNull();
    button('Bekijk de kaarten')!.click();
    await advance(0);
    button('Volgende ronde')!.click();
    await advance(0);
    fixture.detectChanges();
    expect(message()).toBe('Anna begint.');
    await advance(1200);
    expect(labels()).toEqual(['schoppen heer', 'harten heer']);
    expect(el.querySelector('.side__act, .stack__card--active')).toBeNull();
  });

  it('zet bij een zwarte drie alles eronder vast, behalve na het schudden', async () => {
    const pile = { top: 'C9', reachable: 2, blocked: 0, barrier: null, frozen: false };
    const counts = (el: HTMLElement) => el.querySelectorAll('.stack__count')[1].textContent;
    const events = [
      { type: 'discarded', seat: 1, card: 'S3' },
      { type: 'discarded', seat: 0, card: 'D8' },
    ];
    const normal = await render(view({ phase: 'draw', turnSeat: 1, pile }), [1]);
    normal.play(view({ phase: 'draw', turnSeat: 1, pile }), ...events);
    expect(counts(normal.el)).toBe('stapel: 0, 3 vast');
    expect(normal.el.querySelector('.stack__barrier')).not.toBeNull();
    await normal.advance(1700);
    expect(counts(normal.el)).toBe('stapel: 1, 3 vast');

    vi.useRealTimers();
    TestBed.resetTestingModule();
    const shuffled = await render(view({ phase: 'draw', turnSeat: 1, pile, shuffled: true }), [1]);
    shuffled.play(view({ phase: 'draw', turnSeat: 1, pile, shuffled: true }), ...events);
    expect(shuffled.el.querySelector('.stack__barrier')).toBeNull();
    expect(counts(shuffled.el)).toContain('3');
    expect(counts(shuffled.el)).not.toContain('vast');
  });

  it('houdt je keuze vast als er alleen een nieuwe poll binnenkomt', async () => {
    const { tap, set, fixture, all } = await render(view());
    await tap('vrouw', 2);
    set('view', view());
    await fixture.whenStable();
    expect(all('.hand button[aria-pressed=true]').map(name)).toEqual([
      'schoppen vrouw',
      'harten vrouw',
    ]);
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

  it('legt de combinaties op volgorde van rang', async () => {
    const { el } = await render(
      view({
        sides: [
          side({
            melds: [
              KINGS,
              { rank: '5', cards: ['S5', 'H5', 'D5'] },
              { rank: 'A', cards: ['SA', 'HA', 'DA'] },
              { rank: '9', cards: ['S9', 'H9', 'D9'] },
            ],
          }),
          side(),
        ],
      }),
    );
    expect(
      [...el.querySelectorAll('.side--mine .meld')].map((node) => name(node)?.split(':')[0]),
    ).toEqual(['5', '9', 'heer', 'aas']);
  });

  it('gebruikt standaard twee kleuren, los van de andere kaartspellen', async () => {
    const { fixture } = await render(view());
    const prefs = TestBed.inject(CardPreferences);
    expect(prefs.colours()).toBe('two');
    prefs.setColours('four');
    expect(prefs.colours()).toBe('four');
    prefs.setColours('two');
    fixture.destroy();
    expect(prefs.colours()).toBe('four');
  });

  it('behandelt drieën na het schudden als gewone kaarten', async () => {
    const { labels, tap, press, submit, button, el } = await render(
      view({
        shuffled: true,
        hand: ['H3', 'D3', 'S3', 'S5', 'S6', 'XX'],
        sides: [side({ melds: [KINGS] }), side()],
      }),
    );
    expect(labels()[0]).toBe('harten 3');
    expect(button('Rode drie')).toBeUndefined();
    expect(el.querySelector('.meta')?.textContent).toContain('stapel dicht');
    await tap(' 3', 3);
    await press('Neerleggen');
    expect(submit).toHaveBeenCalledWith({
      type: 'meld',
      groups: [{ rank: '3', cards: ['H3', 'D3', 'S3'] }],
    });
  });

  it('laat na het schudden alleen van de stok pakken', async () => {
    const { button, message } = await render(view({ shuffled: true, phase: 'draw' }));
    expect(message()).toBe('Jouw beurt. Pak 2 kaarten van de stok; de stapel is dicht.');
    expect(button('Pak de stapel')).toBeUndefined();
  });

  it('laat zien dat de stok gedraaid is, vanaf het moment dat het gebeurt', async () => {
    const before = view({ phase: 'draw', turnSeat: 1, stock: 0 });
    const { el, play, advance } = await render(before, [1]);
    const notes = () => [...el.querySelectorAll('.stack__note')].map((n) => n.textContent?.trim());
    expect(notes()).toEqual([]);
    expect(el.querySelector('.meta__turned')).toBeNull();
    const pile = { top: null, reachable: 0, blocked: 0, barrier: null, frozen: false };
    play(
      view({ turnSeat: 1, stock: 38, pile, shuffled: true }),
      { type: 'reshuffled', count: 40 },
      { type: 'drew', seat: 1, count: 2 },
    );
    expect(el.querySelector('.turned')?.textContent).toContain('rode 3');
    await advance(4500);
    expect(el.querySelector('.turned')).toBeNull();
    await advance(1500);
    expect(notes()).toEqual(['gedraaid', 'dicht']);
    expect(el.querySelector('.meta__turned')?.textContent).toContain('stapel dicht');
  });

  it('biedt aan de kaarten te laten bewegen als het apparaat dat uit heeft staan', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    try {
      const { button, press } = await render(view());
      await press('Kaarten bewegen niet');
      expect(TestBed.inject(CardPreferences).moves()).toBe(true);
      expect(button('Kaarten bewegen niet')).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('houdt alle meldingen bij in het log, ook van voor je binnenkwam', async () => {
    const { play, advance } = await render(view());
    const log = TestBed.inject(GameLog);
    expect(log.entries().map((entry) => entry.text)).toEqual(['Jij begint.']);
    play(
      view(),
      { type: 'drew', seat: 1, count: 2, time: 5000 },
      { type: 'melded', seat: 1, groups: [{ rank: '3', cards: ['H3', 'S3', 'D3'] }], time: 6000 },
      {
        type: 'roundEnded',
        round: 1,
        out: 1,
        hands: [],
        scores: [
          { seats: [0], total: 120 },
          { seats: [1], total: 540 },
        ],
        time: 7000,
      },
    );
    await advance(8000);
    vi.useRealTimers();
    expect(log.entries().map((entry) => entry.text)).toEqual([
      'Jij begint.',
      'Anna pakt 2 kaarten.',
      'Anna legt neer: 3 × drie.',
      'Anna is uit. Ronde 1: Percy 120, Anna 540',
    ]);
    expect(log.entries()[1].time).toBe(5000);
  });

  it('legt de velden van de anderen boven en het jouwe onder, met hun kaarten andersom', async () => {
    const { el } = await render(
      view({
        variant: '1v1v1',
        players: [0, 1, 2].map((seat) => ({ seat, side: seat, cards: 9 })),
        sides: [side(), side({ melds: [KINGS], total: 1500, minimum: 90 }), side()],
      }),
    );
    const fields = [...el.querySelectorAll('.side')];
    expect(fields.map((node) => node.getAttribute('aria-label'))).toEqual([
      'Anna',
      'Bram',
      'Percy',
    ]);
    expect(fields[0].querySelector('dg-canasta-meld')?.classList).toContain('flipped');
    expect(fields[1].textContent).toContain('Nog niets op tafel: 60 punten nodig');
    expect(fields[2].textContent).toContain('Jouw speelveld');
    expect(need(el)).toBe('Om op tafel te komen: 60 punten nodig');
  });

  it('toont het benodigde aantal punten niet meer als je op tafel ligt', async () => {
    const { el } = await render(view({ sides: [side({ melds: [KINGS] }), side()] }));
    expect(need(el)).toBeUndefined();
  });

  it('telt voor de stapel alleen de kaarten uit je hand', async () => {
    const { el, tap, press } = await render(
      view({ phase: 'draw', hand: ['S5', 'S6', 'S9', 'H9', 'XX'], takeOptions: [['S9', 'H9']] }),
    );
    expect(need(el)).toBe('Voor de stapel, uit je hand: 20 van 60 punten, nog 40 nodig');
    await tap('joker');
    await press('Klaarleggen');
    expect(need(el)).toBe('Voor de stapel, uit je hand: 70 van 60 punten, genoeg');
  });

  it('pakt de stapel met een weggegooide joker, bij de combinatie die je kiest', async () => {
    const { el, message, press, submit, fixture } = await render(
      view({
        phase: 'draw',
        hand: ['S5', 'S6', 'SA', 'HA'],
        pile: { top: 'XX', reachable: 4, blocked: 0, barrier: null, frozen: false },
        sides: [side({ melds: [KINGS] }), side()],
        wildOptions: [
          { rank: 'K', cards: [] },
          { rank: 'A', cards: ['SA', 'HA'] },
        ],
      }),
    );
    expect(message()).toBe(
      'Jouw beurt. Pak 2 kaarten, of de stapel: joker leg je dan meteen neer.',
    );
    await press('Pak de stapel (4)');
    const move = { type: 'takePile', groups: [] };
    expect(submit).toHaveBeenLastCalledWith({ ...move, rank: 'K', cards: [] });
    const select = el.querySelector('select')!;
    expect([...select.options].map((option) => option.textContent?.trim())).toEqual([
      'heer (ligt er al, kaarten: 3)',
      'aas (nieuw, met 2 uit je hand)',
    ]);
    select.value = 'A';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await press('Pak de stapel (4)');
    expect(submit).toHaveBeenLastCalledWith({ ...move, rank: 'A', cards: ['SA', 'HA'] });
  });

  it('maakt van een canasta een stapeltje: rood voor zuiver, zwart voor gemengd', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(CanastaMeld);
    const shown = (kind: string, cards: string[]) => {
      fixture.componentRef.setInput('kind', kind);
      fixture.componentRef.setInput('cards', cards);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.count')?.textContent).toBe(`${cards.length}`);
      return fixture.debugElement
        .queryAll(By.directive(PlayingCard))
        .map((node) => (node.componentInstance as PlayingCard).card());
    };
    expect(shown('natural', ['SK', 'CK', 'SK', 'CK', 'DK', 'HK', 'DK'])).toEqual(['DK']);
    expect(shown('mixed', ['HK', 'DK', 'XX', 'HK', 'CK', 'DK', 'S2', 'SK'])).toEqual(['CK']);
    // Zonder zwarte kaart klopt de kleur toch.
    expect(shown('mixed', ['HK', 'DK', 'XX', 'HK', 'DK', 'S2', 'S2'])).toEqual(['SK']);
  });

  it('legt wilde kaarten bovenaan en de echte kaarten eroverheen', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(CanastaMeld);
    fixture.componentRef.setInput('cards', ['SK', 'XX', 'HK', 'S2']);
    fixture.detectChanges();
    const cards = fixture.debugElement.queryAll(By.directive(PlayingCard));
    expect(cards.map((node) => (node.componentInstance as PlayingCard).card())).toEqual([
      'XX',
      'S2',
      'SK',
      'HK',
    ]);
  });
});
