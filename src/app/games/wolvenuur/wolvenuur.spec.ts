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
  it('toont wakker en slapend precies hetzelfde zolang je het scherm niet vasthoudt', async () => {
    const asleep = await render(view({ phase: 'night' }));
    const before = asleep.el.querySelector('.night')!.innerHTML;
    asleep.fixture.componentRef.setInput('view', view({ phase: 'night', awake: AWAKE }));
    await asleep.fixture.whenStable();
    expect(asleep.el.querySelector('.night')!.innerHTML).toBe(before);
  });

  it('laat alleen tijdens het vasthouden zien wat je weet', async () => {
    const { el, fire, pad } = await render(view({ phase: 'night', awake: AWAKE }));
    await fire(pad('.night'), 'pointerdown');
    expect(el.querySelector('.night__learned')?.textContent).toContain('Cleo');
    await fire(document, 'pointerup');
    expect(el.querySelector('.night__learned')).toBeNull();
  });

  it('kiest door naar een naam te schuiven en los te laten', async () => {
    const { el, fire, pad, submit } = await render(view({ phase: 'night', awake: AWAKE }));
    await fire(pad('.night'), 'pointerdown');
    const target = el.querySelector('[data-target="2"]');
    const original = document.elementFromPoint;
    document.elementFromPoint = () => target;
    try {
      await fire(document, 'pointerup');
    } finally {
      document.elementFromPoint = original;
    }
    expect(submit).toHaveBeenCalledWith({ type: 'pick', target: 2 });
    expect(el.querySelector('.night__targets')).toBeNull();
  });

  it('verbergt alles als het venster de aandacht verliest', async () => {
    const { el, fire, pad } = await render(view({ phase: 'night', awake: AWAKE }));
    await fire(pad('.night'), 'pointerdown');
    await fire(window, 'blur');
    expect(el.querySelector('.night__targets')).toBeNull();
  });

  it('werkt met het toetsenbord: Enter opent, en een naam kiezen kan met een klik', async () => {
    const { el, fixture, pad, submit } = await render(view({ phase: 'night', awake: AWAKE }));
    pad('.night').click();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-target="1"]')!.click();
    expect(submit).toHaveBeenCalledWith({ type: 'pick', target: 1 });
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
