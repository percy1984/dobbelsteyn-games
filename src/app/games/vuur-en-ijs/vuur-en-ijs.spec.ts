import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Side } from './island';
import { VuurEnIjs, VuurEnIjsView } from './vuur-en-ijs';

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

/** Eilanden als tekst: V is vuur, I is ijs, punt is leeg. */
function islands(cells: Record<number, string>): (Side | null)[][] {
  return Array.from({ length: 7 }, (_, island) =>
    [...(cells[island] ?? '.......')].map((cell) =>
      cell === 'V' ? 'fire' : cell === 'I' ? 'ice' : null,
    ),
  );
}

function view(overrides: Partial<VuurEnIjsView> = {}): VuurEnIjsView {
  return {
    fireSeat: 0,
    iceSeat: 1,
    islands: islands({ 4: 'V...I..', 2: '....V..' }),
    owners: Array<Side | null>(7).fill(null),
    turnSeat: 0,
    winnerSeat: null,
    line: null,
    lastMove: null,
    skippedSeat: null,
    ...overrides,
  };
}

async function render(state: VuurEnIjsView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(VuurEnIjs);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', [seat(0, 'Percy'), seat(1, 'Anna')]);
  set('mySeatNo', inputs['mySeatNo'] ?? 0);
  set('activeSeats', inputs['activeSeats'] ?? [0]);
  set('disabled', inputs['disabled'] ?? false);
  set('submit', inputs['submit'] ?? submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const all = (selector: string) => [...el.querySelectorAll<HTMLButtonElement>(selector)];
  return {
    el,
    fixture,
    set,
    submit,
    holes: () => all('.zoom__hole'),
    islandButtons: () => all('.overview__island'),
    tapHole: async (hole: number) => {
      all('.zoom__hole')[hole].click();
      await fixture.whenStable();
    },
    tapIsland: async (island: number) => {
      all('.overview__island')[island].click();
      await fixture.whenStable();
    },
    targets: () => all('.overview__island--target').map((node) => node.dataset['island']),
    message: () => el.querySelector('.vuur__message')?.textContent?.trim(),
  };
}

describe('VuurEnIjs', () => {
  it('begint met het middelste eiland vergroot en alleen je eigen pionnen te kiezen', async () => {
    const { holes, islandButtons, message, el } = await render(view());

    expect(islandButtons()[4].getAttribute('aria-current')).toBe('true');
    expect(holes().map((hole) => !hole.disabled)).toEqual([true, ...Array(6).fill(false)]);
    expect(holes()[0].getAttribute('aria-label')).toBe('Plek boven: Vuur');
    expect(message()).toBe('Kies een van je pionnen.');
    expect(el.querySelector('.vuur__player--me')?.textContent).toContain('Vuur: Percy');
  });

  it('zet na bevestigen naar een plek op hetzelfde eiland', async () => {
    const { tapHole, holes, submit, message } = await render(view());

    await tapHole(0);
    expect(holes().map((hole) => !hole.disabled)).toEqual([
      true,
      true,
      true,
      true,
      false,
      true,
      true,
    ]);
    await tapHole(3);
    expect(message()).toBe('Naar eiland midden, plek linksonder. Tik nog een keer om te zetten.');
    expect(submit).not.toHaveBeenCalled();

    await tapHole(3);
    expect(submit).toHaveBeenCalledWith({ type: 'move', from: [4, 0], to: [4, 3] });
  });

  it('zet naar dezelfde plek op een ander eiland via het overzicht', async () => {
    const { tapHole, tapIsland, targets, islandButtons, submit } = await render(
      view({ islands: islands({ 4: 'V...I..', 2: 'I...V..' }) }),
    );

    await tapHole(0);
    // Op eiland 2 is de plek boven al bezet.
    expect(targets()).toEqual(['0', '1', '3', '5', '6']);
    expect(islandButtons()[1].getAttribute('aria-label')).toBe(
      'Zet naar eiland linksboven, plek boven. Eiland linksboven, van niemand. Vuur: geen. IJs: geen.',
    );
    await tapIsland(1);
    await tapIsland(3);
    expect(submit).not.toHaveBeenCalled();
    await tapIsland(3);
    expect(submit).toHaveBeenCalledWith({ type: 'move', from: [4, 0], to: [3, 0] });
  });

  it('laat een pion los met een tweede tik en vergroot dan weer een ander eiland', async () => {
    const { tapHole, tapIsland, targets, islandButtons } = await render(view());

    await tapHole(0);
    await tapHole(0);
    expect(targets()).toEqual([]);
    await tapIsland(2);
    expect(islandButtons()[2].getAttribute('aria-current')).toBe('true');
  });

  it('houdt de keuze bij het pollen, maar laat hem los als de stand verandert', async () => {
    const { tapHole, set, fixture, targets } = await render(view());
    await tapHole(0);
    set('view', view());
    await fixture.whenStable();
    expect(targets()).not.toEqual([]);

    set('view', view({ islands: islands({ 4: 'VI..I..' }) }));
    await fixture.whenStable();
    expect(targets()).toEqual([]);
  });

  it('laat buiten je beurt wel kijken maar niet zetten', async () => {
    const { holes, tapIsland, islandButtons, message } = await render(
      view({ lastMove: { seat: 0, from: [4, 4], to: [2, 4] } }),
      { activeSeats: [1] },
    );

    expect(holes().every((hole) => hole.disabled)).toBe(true);
    await tapIsland(2);
    expect(islandButtons()[2].getAttribute('aria-current')).toBe('true');
    expect(message()).toBe('Percy ging op plek midden van eiland midden naar rechtsboven.');
  });

  it('stuurt je naar een ander eiland als hier geen pion van je staat', async () => {
    const { message } = await render(
      view({
        islands: islands({ 4: '....I..', 2: '....V..' }),
        lastMove: { seat: 1, from: [4, 0], to: [4, 4] },
      }),
    );

    expect(message()).toBe(
      'Anna ging op eiland midden van boven naar midden. Kies een eiland met een van je pionnen.',
    );
  });

  it('noemt eigenaar en pionnen van een eiland, en de winnende lijn', async () => {
    const owners: (Side | null)[] = ['ice', 'ice', null, 'ice', null, null, null];
    const { islandButtons, el } = await render(
      view({ islands: islands({ 0: 'II.IV..' }), owners, line: [0, 1, 3], winnerSeat: 1 }),
      { activeSeats: [], disabled: true },
    );

    expect(islandButtons()[0].getAttribute('aria-label')).toBe(
      'Eiland boven, van IJs. Vuur: midden. IJs: boven, linksboven, linksonder.',
    );
    expect(el.querySelectorAll('.overview .highlight')).toHaveLength(3);
  });

  it('houdt de focus bij de keuze als de zet mislukt, en anders bij het bord', async () => {
    const { tapHole, holes, el, set, fixture } = await render(view());
    document.body.append(el);
    try {
      await tapHole(0);
      await tapHole(3);
      holes()[3].focus();
      await tapHole(3);
      expect(document.activeElement).toBe(holes()[3]);

      set('submit', async () => set('view', view({ islands: islands({ 4: 'I..VI..' }) })));
      await fixture.whenStable();
      await tapHole(3);
      await fixture.whenStable();
      expect(document.activeElement).toBe(el.querySelector('.overview'));
    } finally {
      el.remove();
    }
  });

  it('meldt wie een beurt moest overslaan', async () => {
    const lastMove = { seat: 0, from: [4, 1], to: [4, 0] } as const;
    const other = await render(view({ lastMove, skippedSeat: 1 }), { lang: 'en' });
    expect(other.message()).toContain('Anna had no moves and was skipped.');

    TestBed.resetTestingModule();
    const mine = await render(view({ lastMove, skippedSeat: 0 }));
    expect(mine.message()).toContain('Je kon niets, dus je sloeg een beurt over.');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    expect((await render(undefined)).holes()).toHaveLength(0);
  });
});
