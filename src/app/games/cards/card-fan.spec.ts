import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CardFan, FanCard } from './card-fan';

@Component({
  imports: [CardFan, FanCard],
  template: `
    <dg-card-fan [count]="cards().length">
      @for (card of cards(); track card) {
        <button type="button" [dgFanCard]="$index">{{ card }}</button>
      }
    </dg-card-fan>
  `,
})
class Host {
  readonly cards = signal([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
}

describe('CardFan', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function render(width: number) {
    let measure = (): void => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          measure = callback;
        }
        observe(): void {
          measure();
        }
        disconnect(): void {
          measure = () => undefined;
        }
      },
    );
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(50);
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const places = () =>
      [...el.querySelectorAll<HTMLElement>('button')].map((card) => [
        Number(card.style.getPropertyValue('--row')),
        Number(card.style.getPropertyValue('--t')),
      ]);
    return { fixture, places };
  }

  it('legt alles op een rij als het past, rond het midden', async () => {
    const { places } = await render(800);
    expect(places()[0]).toEqual([0, -6.5]);
    expect(places()[13]).toEqual([0, 6.5]);
  });

  it('maakt meer rijen als een kaart anders te smal wordt om aan te tikken', async () => {
    const { places, fixture } = await render(328);
    // (328 - 62,5) / 26: elf kaarten passen naast elkaar, dus veertien in twee rijen van zeven.
    expect(places()[6]).toEqual([0, 3]);
    expect(places()[7]).toEqual([1, -3]);
    fixture.componentInstance.cards.set([1, 2, 3]);
    await fixture.whenStable();
    expect(places()).toEqual([
      [0, -1],
      [0, 0],
      [0, 1],
    ]);
  });
});
