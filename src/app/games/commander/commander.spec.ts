import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Commander } from './commander';
import { CommanderApi } from './commander-api';
import { askText, manaText, promptText } from './commander-text';
import {
  Ask,
  CardState,
  CommanderView,
  PlayerState,
  TableView,
  groupCards,
} from './commander-view';

const DEFS = [
  { name: 'Forest', type: 'Basic Land - Forest', image: 'normal/front/a/b/forest.jpg' },
  { name: 'Llanowar Elves', type: 'Creature - Elf Druid', cost: '{G}', text: '{T}: Add {G}.' },
  { name: 'Baas', type: 'Legendary Creature', cost: '{2}{G}' },
];

function seat(seatNo: number, name: string): SeatView {
  return {
    seatNo,
    kind: 'human',
    name,
    isCreator: seatNo === 0,
    isPromoted: false,
    botLevel: null,
    isAway: false,
    isReady: true,
  };
}

function player(no: number, name: string, more: Partial<PlayerState> = {}): PlayerState {
  return {
    seat: no,
    name,
    life: 40,
    hand: 7,
    library: 92,
    battlefield: [],
    command: [],
    graveyard: [],
    exile: [],
    ...more,
  };
}

function table(more: Partial<TableView> = {}): TableView {
  return {
    me: 0,
    turn: 3,
    phase: 'MAIN1',
    active: 0,
    players: [player(0, 'Percy'), player(1, 'Anna'), player(2, 'Bot 1')],
    hand: [],
    stack: [],
    combat: [],
    log: [{ type: 'TURN', text: 'Turn 3' }],
    input: {
      kind: 'InputPassPriority',
      step: 9,
      mine: true,
      text: 'Priority: Percy\nTurn: 3',
      ok: 'OK',
      cancel: 'End Turn',
    },
    full: false,
    defs: DEFS,
    ...more,
  };
}

function view(more: Partial<CommanderView> = {}): CommanderView {
  return {
    phase: 'playing',
    pool: 'toernooi',
    chosen: [0, 1, 2],
    myDeck: 5,
    problem: null,
    pending: 0,
    table: table(),
    ...more,
  };
}

const DECKS = [
  {
    id: 5,
    kind: 'toernooi',
    name: 'Grote Dag',
    chiefs: ['Kinnan'],
    colors: 'UG',
    place: 1,
    players: 90,
  },
  {
    id: 6,
    kind: 'toernooi',
    name: 'Andere Dag',
    chiefs: ['Tymna'],
    colors: 'WB',
    place: 2,
    players: 80,
  },
  { id: 7, kind: 'kant-en-klaar', name: 'Doos (2024)', chiefs: ['Bello'], colors: 'RG' },
];

async function render(state: CommanderView, options: { online?: boolean; hover?: boolean } = {}) {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: options.hover ?? true }));
  TestBed.configureTestingModule({
    providers: [
      {
        provide: CommanderApi,
        useValue: {
          decks: () => Promise.resolve({ online: options.online ?? true, decks: DECKS }),
          online: () => Promise.resolve(options.online ?? true),
        },
      },
    ],
  });
  TestBed.inject(I18n).setLang('nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Commander);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', [seat(0, 'Percy'), seat(1, 'Anna'), seat(2, 'Bot 1')]);
  set('mySeatNo', 0);
  set('submit', submit);
  await fixture.whenStable();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string): HTMLButtonElement =>
    [...el.querySelectorAll('button')].find((b) => b.textContent.includes(text))!;
  return {
    el,
    submit,
    set,
    button,
    text: () => el.textContent.replace(/\s+/g, ' '),
    click: async (text: string): Promise<void> => {
      button(text).click();
      await fixture.whenStable();
    },
    stable: () => fixture.whenStable(),
  };
}

const forest = (id: number, more: Partial<CardState> = {}): CardState => ({ id, def: 0, ...more });
const elf = (id: number, more: Partial<CardState> = {}): CardState => ({
  id,
  def: 1,
  power: 1,
  toughness: 1,
  ...more,
});

describe('Commander', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('laat een deck kiezen uit de ingestelde soort, met zoeken en kleuren', async () => {
    const { el, submit, click, text, stable } = await render(
      view({ phase: 'decks', chosen: [], myDeck: null, table: null }),
    );
    expect(el.querySelectorAll('.deck')).toHaveLength(2);
    expect(text()).toContain('Plek 1 van 90 spelers');

    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'tymna';
    search.dispatchEvent(new Event('input'));
    await stable();
    expect(el.querySelectorAll('.deck')).toHaveLength(1);

    await click('Tymna');
    expect(submit).toHaveBeenCalledWith({ type: 'deck', deck: 6 });
    await click('Verras mij');
    expect(submit).toHaveBeenLastCalledWith({ type: 'deck', deck: 0 });
  });

  it('zegt op wie er gewacht wordt en of de spelcomputer uit staat', async () => {
    const { text } = await render(view({ phase: 'decks', chosen: [0], table: null }), {
      online: false,
    });
    expect(text()).toContain('Jouw deck: Kinnan');
    expect(text()).toContain('Anna en Bot 1 kiest nog een deck.');
    expect(text()).toContain('De spelcomputer staat uit');
  });

  it('stuurt knoppen en kaarten door met het stapnummer', async () => {
    const { submit, click, text } = await render(
      view({ table: table({ hand: [elf(12, { act: true })] }) }),
    );
    expect(text()).toContain('Jouw beurt: speel een kaart of ga verder.');
    await click('Naar het gevecht');
    expect(submit).toHaveBeenLastCalledWith({ type: 'act', do: 'ok', step: 9 });
    await click('Llanowar Elves');
    expect(submit).toHaveBeenLastCalledWith({ type: 'act', do: 'card', step: 9, id: 12 });
  });

  it('laat een kaart op een aanraakscherm eerst zien voor je hem speelt', async () => {
    const { submit, click, el } = await render(
      view({ table: table({ hand: [elf(12, { act: true })] }) }),
      { hover: false },
    );
    await click('Llanowar Elves');
    expect(submit).not.toHaveBeenCalled();
    expect(el.querySelector('dialog[open]')?.textContent).toContain('{T}: Add {G}.');
    await click('Gebruik deze kaart');
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'card', step: 9, id: 12 });
  });

  it('speelt niet per ongeluk als Bekijken aan staat', async () => {
    const { submit, click } = await render(
      view({ table: table({ hand: [elf(12, { sel: true })] }) }),
    );
    await click('Bekijken');
    await click('Llanowar Elves');
    expect(submit).not.toHaveBeenCalled();
  });

  it('wijst een speler aan als dat gevraagd wordt', async () => {
    const players = [player(0, 'Percy'), player(1, 'Anna', { sel: true })];
    const { submit, el, stable } = await render(view({ table: table({ players }) }));
    el.querySelector<HTMLButtonElement>('.others .who')!.click();
    await stable();
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'player', step: 9, id: 1 });
  });

  it('zegt op wie je wacht als er niets van je gevraagd wordt', async () => {
    const input = { ...table().input, mine: false, ok: undefined, cancel: undefined };
    const players = [player(0, 'Percy'), player(1, 'Anna', { priority: true })];
    const { el } = await render(view({ table: table({ input, players }) }));
    expect(el.querySelector('.prompt')?.textContent.trim()).toBe('Wachten op Anna');
  });

  it('laat je een kaart toch proberen als de schatting nee zegt', async () => {
    const { submit, click, el, text, set, stable } = await render(
      view({ table: table({ hand: [elf(41)] }) }),
    );
    el.querySelector<HTMLElement>('.hand button')!.click();
    await stable();
    await click('Toch proberen');
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'card', id: 41, step: 9 });
    const input = {
      kind: 'InputPayManaOfCostPayment',
      step: 10,
      mine: true,
      text: 'Llanowar Elves\n\nPay Mana Cost: {G}',
      cancel: 'Cancel',
    };
    set('view', view({ table: table({ input }) }));
    await stable();
    expect(text()).toContain('Betaal G voor Llanowar Elves. Tik zelf je manabronnen aan.');
  });

  it('laat zien of een uitrusting los ligt of vastzit, en hoe je hem geeft', async () => {
    const defs = [...DEFS, { name: 'Masker', type: 'Legendary Artifact - Equipment' }];
    const show = (cards: CardState[]): CommanderView =>
      view({
        table: table({
          defs,
          players: [player(0, 'Percy', { battlefield: cards }), player(1, 'Anna')],
        }),
      });
    const { submit, click, el, text, set, stable } = await render(
      show([elf(41), { id: 42, def: 3, act: true }]),
      { hover: false },
    );
    const badge = (): string => el.querySelector('.mine .badge--tie')?.textContent.trim() ?? '';
    expect(badge()).toBe('los');
    el.querySelector<HTMLElement>('[data-id="42"]')!.click();
    await stable();
    expect(text()).toContain('Ligt los en doet nog niets.');
    await click('Uitrusten');
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'card', id: 42, step: 9 });

    set('view', show([elf(41), { id: 42, def: 3, on: 41 }]));
    await stable();
    expect(badge()).toBe('vast');
    el.querySelector<HTMLElement>('[data-id="42"]')!.click();
    await stable();
    expect(text()).toContain('Zit vast aan Llanowar Elves.');
    el.querySelector<HTMLElement>('[data-id="41"]')!.click();
    await stable();
    expect(text()).toContain('Heeft aan zich: Masker.');
  });

  it('laat je kiezen uit je deck als je erin mag zoeken', async () => {
    const input = {
      kind: 'InputSelectEntitiesFromList',
      step: 12,
      mine: true,
      text: 'Baas\nSelect a card from your library',
      cancel: 'Cancel',
    };
    const seen: CardState[] = [
      { id: 50, def: 1 },
      { id: 51, def: 0, sel: true },
      { id: 52, def: 0, sel: true },
    ];
    const players = [player(0, 'Percy', { seen }), player(1, 'Anna')];
    const { el, submit, stable } = await render(view({ table: table({ input, players }) }));
    const ask = el.querySelector('dg-commander-ask')!;
    expect(ask.querySelector('h2')?.textContent).toContain('Baas: kies een kaart uit je deck');
    const cards = ask.querySelectorAll<HTMLElement>('dg-commander-card button');
    expect(cards.length).toBe(1);
    cards[0].click();
    await stable();
    ask.querySelector<HTMLElement>('footer .button')!.click();
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'card', id: 51, step: 12 });
  });

  it('toont de stapel en het gevecht in woorden', async () => {
    const players = [
      player(0, 'Percy', { battlefield: [elf(3, { blocking: true })] }),
      player(1, 'Anna', { battlefield: [elf(4, { attacking: true })] }),
    ];
    const { text } = await render(
      view({
        table: table({
          players,
          stack: [{ id: 8, text: 'Baas', seat: 1, card: { id: 30, def: 2 }, targets: ['Percy'] }],
          combat: [{ id: 4, seat: 0, blockers: [3] }],
        }),
      }),
    );
    expect(text()).toContain('Anna gebruikt Baas. Reageer of laat doorgaan.');
    expect(text()).toContain('Llanowar Elves valt Percy aan. Geblokkeerd door Llanowar Elves.');
    expect(text()).toContain('Laat doorgaan');
  });

  const ask = (more: Partial<Ask>): CommanderView =>
    view({ table: table({ ask: { id: 4, kind: 'many', title: 'Kies', ...more } }) });
  const cards = [
    { text: 'Forest', card: forest(1) },
    { text: 'Llanowar Elves', card: elf(2) },
    { text: 'Baas', card: { id: 3, def: 2 } },
  ];

  it('laat kaarten kiezen binnen de grenzen', async () => {
    const { submit, click, button } = await render(ask({ min: 2, max: 2, options: cards }));
    expect(button('Klaar').disabled).toBe(true);
    await click('Baas');
    await click('Forest');
    await click('Llanowar Elves'); // een derde kan er niet bij
    await click('Klaar');
    expect(submit).toHaveBeenCalledWith({ type: 'act', ask: 4, pick: [2, 0] });
  });

  it('houdt je keuze vast als dezelfde vraag opnieuw binnenkomt', async () => {
    const { submit, click, set, stable } = await render(ask({ min: 1, max: 1, options: cards }));
    await click('Baas');
    set('view', ask({ min: 1, max: 1, options: cards }));
    await stable();
    await click('Klaar');
    expect(submit).toHaveBeenCalledWith({ type: 'act', ask: 4, pick: [2] });
  });

  it('beantwoordt een keuze uit teksten, een ja-neevraag en een verdeling', async () => {
    const one = await render(
      ask({ kind: 'one', min: 0, max: 1, options: [{ text: 'A' }, { text: 'Bee' }] }),
    );
    await one.click('Bee');
    expect(one.submit).toHaveBeenCalledWith({ type: 'act', ask: 4, pick: [1] });

    one.set('view', ask({ id: 5, kind: 'confirm', yes: 'Yes', no: 'No' }));
    await one.stable();
    await one.click('Nee');
    expect(one.submit).toHaveBeenLastCalledWith({ type: 'act', ask: 5, yes: false });

    const options = [
      { text: 'Beer', lethal: 2 },
      { text: 'Wolf', lethal: 1 },
    ];
    one.set('view', ask({ id: 6, kind: 'amounts', title: 'damage', total: 5, options }));
    await one.stable();
    expect(one.text()).toContain('Verdeel de schade');
    await one.click('Klaar');
    expect(one.submit).toHaveBeenLastCalledWith({ type: 'act', ask: 6, amounts: [2, 3] });
  });

  it('laat zoeken in een lange lijst en een kaartnaam intikken', async () => {
    const options = Array.from({ length: 20 }, (_, i) => ({ text: `Soort ${i}` }));
    const { el, submit, click, set, stable } = await render(
      ask({ kind: 'many', title: 'Choose a creature type', min: 1, max: 1, options }),
    );
    const search = async (text: string): Promise<void> => {
      const field = el.querySelector<HTMLInputElement>('.find input')!;
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await stable();
    };
    expect(el.querySelectorAll('.option')).toHaveLength(20);
    await search('soort 17');
    expect(el.querySelectorAll('.option')).toHaveLength(1);
    await click('Soort 17');
    expect(submit).toHaveBeenCalledWith({ type: 'act', ask: 4, pick: [17] });

    set('view', ask({ id: 5, kind: 'one', min: 1, max: 1, find: true, options: [] }));
    await stable();
    await search('Sol Ring');
    await click('Neem deze naam');
    expect(submit).toHaveBeenLastCalledWith({ type: 'act', ask: 5, name: 'Sol Ring' });
  });

  it('laat bij scry kaarten onderop leggen door niets te kiezen', async () => {
    const { submit, click, text } = await render(
      ask({ kind: 'order', title: 'scry', min: 0, max: 3, options: cards }),
    );
    expect(text()).toContain('Wat hou je bovenop je stapel?');
    await click('Klaar');
    expect(submit).toHaveBeenCalledWith({ type: 'act', ask: 4, pick: [] });
  });

  it('laat betalen met mana die je al hebt en met leven', async () => {
    const { submit, click } = await render(
      view({
        table: table({
          players: [player(0, 'Percy', { mana: { B: 2 }, sel: true }), player(1, 'Anna')],
          input: {
            ...table().input,
            kind: 'InputPayManaOfCostPayment',
            text: 'Pay Mana Cost: {B}',
          },
        }),
      }),
    );
    await click('zwart');
    expect(submit).toHaveBeenLastCalledWith({ type: 'act', do: 'mana', id: 4, step: 9 });
    await click('Betaal 2 leven');
    expect(submit).toHaveBeenLastCalledWith({ type: 'act', do: 'player', id: 0, step: 9 });
  });

  it('laat de hand zien die een ander aan je toont', async () => {
    const { submit, click, text } = await render(
      view({
        table: table({
          revealed: [forest(1), elf(2)],
          input: {
            ...table().input,
            kind: 'InputConfirm',
            text: "Looking at cards in Anna's hand",
          },
        }),
      }),
    );
    expect(text()).toContain('Kaarten uit de hand van Anna');
    await click('Klaar');
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'ok', step: 9 });
  });

  it('vraagt om bevestiging bij opgeven', async () => {
    const { submit, click } = await render(view());
    await click('Menu');
    await click('Opgeven');
    expect(submit).not.toHaveBeenCalled();
    await click('Ja, ik geef op');
    expect(submit).toHaveBeenCalledWith({ type: 'act', do: 'concede', step: 9 });
  });

  it('verbergt de knoppen na afloop en meldt een storing', async () => {
    const { set, stable, el, text } = await render(view({ phase: 'over', problem: 'stuk' }));
    set('result', { winners: [] });
    await stable();
    expect(el.querySelector('.prompt')).toBeNull();
    expect(text()).toContain('Er is geen winnaar.');
  });
});

describe('groupCards', () => {
  it('stapelt gelijke kaarten en legt aanhangsels achter hun kaart', () => {
    const groups = groupCards([
      forest(1),
      elf(2, { on: 5 }),
      forest(3),
      forest(4, { tapped: true }),
      elf(5),
      elf(6),
    ]);
    expect(groups.map((g) => [g.card.id, g.count, g.attached])).toEqual([
      [1, 2, false],
      [4, 1, false],
      [5, 1, false],
      [2, 1, true],
      [6, 1, false],
    ]);
  });
});

describe('teksten', () => {
  it('vertaalt vaste zinnen en laat de rest staan', () => {
    TestBed.inject(I18n).setLang('nl');
    const i18n = TestBed.inject(I18n);
    expect(askText(i18n, 'Do you want to pay 2 life?')).toBe('Wil je 2 leven betalen?');
    expect(askText(i18n, 'Something new')).toBe('Something new');
    const prompt = (text: string): string =>
      promptText(i18n, table({ input: { kind: 'InputSelectTargets', step: 1, mine: true, text } }));
    expect(
      prompt('Expedition Map\n - {2}, {T}: Search your library.\nSelect a card from your library'),
    ).toBe('Expedition Map: kies een kaart uit je deck');
    expect(
      prompt(
        'Electrolyze - Deal 2.\n\nSelect any target\nTargeted:\nAnna\n(1 more can be targeted)',
      ),
    ).toBe('Electrolyze: kies een wezen, speler of planeswalker (nog: 1)');
    expect(prompt('Turf War - Cannot target this card (must have different controllers)')).toBe(
      'Turf War: deze kaart kan niet, kies van elke speler hooguit één kaart. Kies een andere.',
    );
    expect(prompt('Shock - Cannot target this card (Shroud? Protection? Restrictions).')).toBe(
      'Shock: deze kaart kan niet, hij is beschermd of voldoet niet aan de voorwaarde. Kies een andere.',
    );
    expect(
      prompt('Shock - Cannot target this player (Hexproof? Protection? Restrictions?).'),
    ).toContain('Shock: deze speler kun je niet kiezen');
    expect(
      askText(i18n, "Ornithopter cannot be blocked with 1 creatures you've assigned"),
    ).toContain('Ornithopter mag je niet met 1 wezen(s) blokkeren. Zet er een bij');
    expect(
      askText(i18n, "Rakdos, Lord of Riots can't be played right now: there is no valid target."),
    ).toContain('Je kunt Rakdos, Lord of Riots nu niet spelen');
    expect(askText(i18n, 'There is nothing to undo right now.')).toBe(
      'Er valt nu niets ongedaan te maken.',
    );
    expect(askText(i18n, 'Clay Golem: Anna rolled 6')).toBe('Clay Golem: Anna gooide 6');
    expect(manaText('{2}{B}{G}')).toBe('2 B G');
  });
});
