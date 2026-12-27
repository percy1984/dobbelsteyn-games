import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Box, CardFlights, flightFrames } from './card-flights';

const box = (x: number, y: number, width = 40): Box => ({ x, y, width, height: width * 1.4 });

@Component({
  imports: [CardFlights],
  template: `
    <div>
      <dg-card-flights
        ><ng-template let-card
          ><b>{{ card }}</b></ng-template
        ></dg-card-flights
      >
      <span data-spot="hand"></span>
      <button data-card="S9">schoppen 9</button>
    </div>
  `,
})
class Host {
  readonly flights = viewChild.required(CardFlights);
}

describe('CardFlights', () => {
  const animate = vi.fn();

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, flights: fixture.componentInstance.flights(), el };
  }

  beforeEach(() => {
    animate.mockClear();
    HTMLElement.prototype.animate = animate;
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  });

  it('laat elke kaart een seconde vliegen, steeds 0,2 seconde na de vorige', async () => {
    const { flights, el, fixture } = await setup();
    const list = [5, null, 7].map((card) => ({ card, from: box(0, 0), to: box(100, 50) }));
    const start = performance.now();
    const done = flights.fly(list);
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(3));

    expect(animate.mock.calls.map(([, { duration, delay }]) => [duration, delay])).toEqual([
      [1000, 0],
      [1000, 200],
      [1000, 400],
    ]);
    // Een dichte kaart laat niet zien welke het is.
    expect([...el.querySelectorAll('.flight')].map((f) => f.textContent?.trim())).toEqual([
      '5',
      '',
      '7',
    ]);
    expect(await done).toBe(true);
    expect(performance.now() - start).toBeGreaterThanOrEqual(1390);
    await fixture.whenStable();
    expect(el.querySelectorAll('.flight')).toHaveLength(0);
  });

  it('slaat de vlucht over bij minder beweging of zonder bekende plek', async () => {
    const { flights } = await setup();
    expect(await flights.fly([{ card: 1, from: null, to: box(1, 1) }])).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(flights.ready()).toBe(false);
    expect(await flights.fly([{ card: 1, from: box(0, 0), to: box(1, 1) }])).toBe(false);
    vi.unstubAllGlobals();
    expect(animate).not.toHaveBeenCalled();
  });

  it('doet niets meer als de speler het spel verlaten heeft', async () => {
    const { flights, fixture } = await setup();
    fixture.destroy();
    await flights.rendered();
    expect(await flights.fly([{ card: 1, from: box(0, 0), to: box(1, 1) }])).toBe(false);
  });

  it('onthoudt waar een eigen kaart lag', async () => {
    const { flights, el } = await setup();
    const at = (left: number) => () => ({ left, top: 0, width: 40, height: 56 }) as DOMRect;
    el.querySelector<HTMLElement>('[data-card]')!.getBoundingClientRect = at(200);
    el.querySelector<HTMLElement>('[data-spot]')!.getBoundingClientRect = at(0);
    flights.remember();
    expect(flights.own('S9')?.x).toBe(220);
    // Daarna, of bij een andere kaart: het midden van de hand.
    expect(flights.own('S9')?.x).toBe(20);
  });

  it('begint en eindigt precies op de twee plekken, met de maat daar', () => {
    const frames = flightFrames(
      { from: box(20, 28, 20), to: box(200, 100, 40), width: 40, height: 56 },
      { left: 0, top: 0 },
    );
    expect(frames[0]['transform']).toBe('translate(0px, 0px) scale(0.5)');
    expect(frames.at(-1)?.['transform']).toBe('translate(180px, 72px) scale(1)');
  });
});
