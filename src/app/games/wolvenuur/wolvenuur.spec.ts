import { TestBed } from '@angular/core/testing';
import { EN } from '../../core/i18n/en';
import { I18n } from '../../core/i18n/i18n';
import { NL } from '../../core/i18n/nl';
import { SeatView } from '../../core/lobby/lobby.models';
import { motifFor } from './storyteller';
import { Wolvenuur } from './wolvenuur';
import { AwakeView, WolvenuurView } from './wolvenuur.models';

const NAMES = ['Percy', 'Anna', 'Bram', 'Cleo', 'Daan'];
const SEATS: readonly SeatView[] = NAMES.map((name, seatNo) => ({
  seatNo,
  kind: seatNo === 4 ? 'bot' : 'human',
  name,
  isCreator: seatNo === 0,
  isPromoted: false,
  botLevel: seatNo === 4 ? 5 : null,
  isAway: false,
  isReady: true,
}));

function view(overrides: Partial<WolvenuurView> = {}): WolvenuurView {
  return {
    phase: 'day',
    night: 1,
    deck: [{ role: 'wolf', count: 1 }],
    players: SEATS.map(({ seatNo }) => ({ seat: seatNo, alive: true, role: null })),
    myRole: 'stargazer',
    awake: null,
    ready: [],
    voted: [],
    myVote: null,
    last: null,
    rounds: [],
    winner: null,
    remaining: null,
    paused: false,
    voice: 1,
    cues: [],
    ...overrides,
  };
}

const AWAKE: AwakeView = {
  step: 'stargazer',
  targets: [1, 2],
  pick: null,
  mates: [],
  learned: [{ seat: 3, value: true }],
};

async function render(state: WolvenuurView) {
  localStorage.clear();
  TestBed.inject(I18n).setLang('nl');
  const submit = vi.fn().mockResolvedValue(undefined);
  const fixture = TestBed.createComponent(Wolvenuur);
  fixture.componentRef.setInput('view', state);
  fixture.componentRef.setInput('seats', SEATS);
  fixture.componentRef.setInput('mySeatNo', 0);
  fixture.componentRef.setInput('submit', submit);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const fire = async (target: EventTarget, type: string, init: PointerEventInit = {}) => {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, ...init }),
    );
    await fixture.whenStable();
  };
  return {
    el,
    fixture,
    submit,
    fire,
    pad: (scope: string) => el.querySelector<HTMLButtonElement>(`${scope} dg-hold-pad button`)!,
    button: (text: string) =>
      [...el.querySelectorAll('button')].find((item) => item.textContent?.includes(text)),
  };
}

describe('Wolvenuur', () => {
  it('toont een slaper niets, wat zijn rol ook is', async () => {
    const { el, fixture } = await render(view({ phase: 'night' }));
    const before = el.querySelector('.night')!.innerHTML;
    expect(el.querySelectorAll('.night button')).toHaveLength(0);
    fixture.componentRef.setInput('view', view({ phase: 'night', myRole: 'wolf' }));
    await fixture.whenStable();
    expect(el.querySelector('.night')!.innerHTML).toBe(before);
  });

  it('laat zien wat je kunt doen zodra je geroepen wordt, en kiest met een tik', async () => {
    const { el, fixture, submit } = await render(view({ phase: 'night' }));
    const show = async (awake: AwakeView | null) => {
      fixture.componentRef.setInput('view', view({ phase: 'night', awake }));
      await fixture.whenStable();
    };
    const herbalist: AwakeView = { ...AWAKE, step: 'herbalist', learned: [] };
    await show(herbalist);
    const targets = [...el.querySelectorAll<HTMLButtonElement>('.target')];
    expect(targets.map((item) => item.textContent?.trim())).toEqual(['Anna', 'Bram']);
    targets[1].click();
    expect(submit).toHaveBeenCalledWith({ type: 'pick', target: 2 });

    await show({ ...herbalist, pick: 2 });
    expect(el.querySelector('.night')?.textContent).toContain('Gekozen: Bram');
    expect(el.querySelector('.target--picked')?.textContent).toContain('Bram');

    await show(null);
    expect(el.querySelector('.target')).toBeNull();
    expect(el.querySelector('.night')?.textContent).not.toContain('Bram');
  });

  it('laat een tik in de nacht en op je rol niet horen of voelen', async () => {
    const { el, pad } = await render(view({ phase: 'night', awake: AWAKE }));
    expect(el.querySelector('.target')?.closest('[data-fx="off"]')).not.toBeNull();
    expect(pad('.role').closest('[data-fx="off"]')).not.toBeNull();
  });

  it('toont het antwoord van vannacht meteen', async () => {
    const awake: AwakeView = { ...AWAKE, targets: [], pick: 3 };
    const { el } = await render(view({ phase: 'night', awake }));
    expect(el.querySelector('.night__answer')?.textContent).toMatch(/Cleo:\s*wolf/);
  });

  it('verbergt je rol als het venster de aandacht verliest', async () => {
    const { el, fire, pad } = await render(view());
    await fire(pad('.role'), 'pointerdown');
    expect(el.querySelector('.role__card')?.textContent).toContain('Sterrenlezer');
    await fire(window, 'blur');
    expect(el.querySelector('.role__card')?.textContent).not.toContain('Sterrenlezer');
  });

  it('vraagt je eerst je rol te bekijken', async () => {
    const { el, fire, pad, button, submit } = await render(view({ phase: 'roles' }));
    expect(button('Ik ken mijn rol')!.disabled).toBe(true);
    expect(el.querySelector('.role__card')?.textContent).not.toContain('Sterrenlezer');
    await fire(pad('.role'), 'pointerdown');
    expect(el.querySelector('.role__card')?.textContent).toContain('Sterrenlezer');
    await fire(document, 'pointerup');
    button('Ik ken mijn rol')!.click();
    expect(submit).toHaveBeenCalledWith({ type: 'ready', target: undefined });
  });

  it('stemt op een levende speler of blanco', async () => {
    const players = view().players.map((p) => (p.seat === 2 ? { ...p, alive: false } : p));
    const { el, button, submit } = await render(view({ phase: 'vote', players }));
    const choices = [...el.querySelectorAll('.ballot__choice')].map((b) => b.textContent?.trim());
    expect(choices).toEqual(['Anna', 'Cleo', 'Daan', 'Blanco']);
    button('Blanco')!.click();
    expect(submit).toHaveBeenCalledWith({ type: 'vote', target: -1 });
  });

  it('laat bij het stemmen alle vorige stemrondes zien, per speler en de nieuwste eerst', async () => {
    const players = view().players.map((p) =>
      p.seat === 2 ? { ...p, alive: false, role: 'stargazer' as const } : p,
    );
    const rounds = [
      { day: 1, seat: null, votes: [{ seat: 2, target: 3 }] },
      { day: 2, seat: 3, votes: [{ seat: 2, target: null }] },
    ];
    const { el, fixture } = await render(view({ phase: 'vote', players, rounds }));
    const text = (selector: string) =>
      [...el.querySelectorAll(selector)].map((n) => n.textContent?.replace(/\s+/g, ' ').trim());
    expect(text('dg-vote-history thead th')).toEqual(['Dag 2 Cleo eruit', 'Dag 1 Niemand eruit']);
    expect(text('dg-vote-history tbody tr:nth-child(3) > *')).toEqual([
      'Bram Sterrenlezer',
      'Blanco',
      'Cleo',
    ]);
    expect(text('dg-vote-history tbody tr:nth-child(1) td')).toEqual(['–', '–']);
    fixture.componentRef.setInput('view', view());
    await fixture.whenStable();
    expect(el.querySelector('dg-vote-history')).toBeNull();
  });

  it('laat een uitgeschakelde speler niet stemmen', async () => {
    const players = view().players.map((p) => (p.seat === 0 ? { ...p, alive: false } : p));
    const { el } = await render(view({ phase: 'vote', players }));
    expect(el.querySelector('.ballot')).toBeNull();
  });

  it('telt alleen mensen die nog meedoen', async () => {
    const { el } = await render(view({ ready: [1, 4] }));
    expect(el.textContent).toContain('1 van 4 klaar');
  });

  it('laat de stem overnemen als die weg is', async () => {
    const { el, button, submit } = await render(view({ phase: 'night', paused: true }));
    expect(el.querySelector('.night')).toBeNull();
    button('Laat mijn telefoon de stem zijn')!.click();
    expect(submit).toHaveBeenCalledWith({ type: 'voice' });
  });

  it('heeft een tekst en een motief voor elke roep', () => {
    const steps = ['stargazer', 'herbalist', 'wolves', 'tracker'];
    const keys = [
      'night',
      'day',
      'vote',
      ...steps.flatMap((step) => [`wake.${step}`, `sleep.${step}`]),
      ...['first', 'quiet', 'victim'].map((key) => `dawn.${key}`),
      ...['none', 'out'].map((key) => `verdict.${key}`),
      ...['village', 'wolves', 'wisp'].map((key) => `over.${key}`),
    ];
    for (const key of keys) {
      expect(NL).toHaveProperty([`game.wolvenuur.say.${key}`]);
      expect(EN).toHaveProperty([`game.wolvenuur.say.${key}`]);
    }
    expect(new Set(steps.map((step) => motifFor(`wake.${step}`))).size).toBe(4);
  });
});
