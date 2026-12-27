import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { SeatView } from '../../core/lobby/lobby.models';
import { Nim, NimView } from './nim';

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

function view(overrides: Partial<NimView> = {}): NimView {
  return {
    startRows: [7, 5, 3],
    rows: [7, 5, 3],
    maxTake: null,
    last: 'loses',
    lastMove: null,
    turnSeat: 0,
    winnerSeat: null,
    ...overrides,
  };
}

async function render(state: NimView | undefined, inputs: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.inject(I18n).setLang((inputs['lang'] as 'nl' | 'en') ?? 'nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Nim);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('view', state);
  set('seats', [seat(0, 'Percy'), seat(1, 'Anna')]);
  set('mySeatNo', 0);
  set('activeSeats', inputs['activeSeats'] ?? [0]);
  set('result', inputs['result'] ?? null);
  set('disabled', inputs['disabled'] ?? false);
  set('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const match = (label: string): HTMLButtonElement =>
    el.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
  return {
    el,
    submit,
    set,
    match,
    tap: async (label: string): Promise<void> => {
      match(label).click();
      await fixture.whenStable();
    },
    stable: () => fixture.whenStable(),
    matches: () => [...el.querySelectorAll<HTMLButtonElement>('button.match')],
    selected: () => el.querySelectorAll('.match--selected').length,
    take: () => el.querySelector<HTMLButtonElement>('.nim__take')!,
    text: (selector: string) => el.querySelector(selector)?.textContent?.trim(),
  };
}

describe('Nim', () => {
  it('toont de rijen met lucifers en de regel over de laatste', async () => {
    const { matches, text, el } = await render(view());

    expect(matches()).toHaveLength(15);
    expect(text('.nim__rule')).toBe('Wie de laatste lucifer neemt, verliest.');
    expect(el.querySelector('.row')?.getAttribute('aria-label')).toBe('Rij 1: 7 over');
  });

  it('kiest de aangetikte lucifer en alles rechts ervan, en neemt ze na bevestigen', async () => {
    const { tap, selected, take, submit } = await render(view());
    expect(take().disabled).toBe(true);

    await tap('Rij 2: neem 3');
    expect(selected()).toBe(3);
    expect(take().textContent?.trim()).toBe('Neem 3');
    expect(submit).not.toHaveBeenCalled();

    take().click();
    expect(submit).toHaveBeenCalledWith({ type: 'take', row: 1, count: 3 });
  });

  it('verplaatst de keuze naar een andere rij en haalt hem weg bij nog een keer tikken', async () => {
    const { tap, selected, match } = await render(view());

    await tap('Rij 2: neem 3');
    await tap('Rij 1: neem 2');
    expect(selected()).toBe(2);
    expect(match('Rij 1: neem 2').getAttribute('aria-pressed')).toBe('true');
    expect(match('Rij 1: neem 1').getAttribute('aria-pressed')).toBe('false');

    await tap('Rij 1: neem 2');
    expect(selected()).toBe(0);
  });

  it('laat bij een maximum alleen de laatste lucifers kiezen', async () => {
    const { matches, text } = await render(view({ startRows: [15], rows: [15], maxTake: 3 }));

    expect(matches().filter((match) => !match.disabled)).toHaveLength(3);
    expect(text('.nim__rule')).toContain('hooguit 3 per beurt');
  });

  it('houdt de keuze bij het pollen, maar laat hem los als de stand verandert', async () => {
    const { tap, set, stable, selected } = await render(view());
    await tap('Rij 1: neem 4');

    set('view', view());
    await stable();
    expect(selected()).toBe(4);

    set('view', view({ rows: [7, 5, 1], lastMove: { seat: 1, row: 2, count: 2 } }));
    await stable();
    expect(selected()).toBe(0);
  });

  it('staat niets toe buiten je beurt of als er een zet onderweg is', async () => {
    const other = await render(view({ turnSeat: 1 }), { activeSeats: [1] });
    expect(other.matches().every((match) => match.disabled)).toBe(true);

    TestBed.resetTestingModule();
    const busy = await render(view(), { disabled: true });
    expect(busy.matches().every((match) => match.disabled)).toBe(true);
  });

  it('laat zien wat er net genomen is en door wie', async () => {
    const { el, text, set, stable } = await render(
      view({ rows: [7, 2, 3], lastMove: { seat: 1, row: 1, count: 3 } }),
    );
    expect(el.querySelectorAll('.match--just-taken')).toHaveLength(3);
    expect(text('.nim__last')).toBe('Anna nam 3 uit rij 2, nog 2 over.');

    set('view', view({ rows: [6, 2, 3], lastMove: { seat: 0, row: 0, count: 1 } }));
    await stable();
    expect(text('.nim__last')).toBe('Jij nam 1 uit rij 1, nog 6 over.');
    expect(el.querySelectorAll('.match--just-taken')).toHaveLength(1);
  });

  it('houdt de focus bij het bord nadat je lucifers genomen hebt', async () => {
    const { el, tap, take, stable } = await render(view());
    document.body.append(el);
    try {
      await tap('Rij 2: neem 3');
      take().focus();
      take().click();
      await stable();

      expect(document.activeElement).toBe(el.querySelector('.nim__board'));
    } finally {
      el.remove();
    }
  });

  it('legt in het kort uit hoe het werkt', async () => {
    const { text } = await render(view());

    expect(text('.nim__help summary')).toBe('Hoe werkt het?');
    expect(text('.nim__help p')).toContain('één rij');
  });

  it('verbergt de knop na afloop', async () => {
    const { el } = await render(view({ rows: [0, 0, 0], turnSeat: null, winnerSeat: 0 }), {
      activeSeats: [],
      disabled: true,
      result: { winners: [0] },
    });

    expect(el.querySelector('.nim__take')).toBeNull();
  });

  it('is vertaald', async () => {
    const { text, take } = await render(view({ last: 'wins' }), { lang: 'en' });

    expect(text('.nim__rule')).toBe('Whoever takes the last match wins.');
    expect(take().textContent?.trim()).toBe('Choose matches');
  });

  it('is bruikbaar zonder spelstaat (bijvoorbeeld net voor het begin)', async () => {
    const { matches } = await render(undefined);

    expect(matches()).toHaveLength(0);
  });
});
