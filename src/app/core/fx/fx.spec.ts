import { TestBed } from '@angular/core/testing';
import { Fx } from './fx';

describe('Fx', () => {
  const vibrate = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    vibrate.mockClear();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  });
  afterEach(() => Reflect.deleteProperty(navigator, 'vibrate'));

  it('staat standaard aan en trilt mee, ook zonder Web Audio', () => {
    const fx = TestBed.inject(Fx);

    expect(fx.enabled()).toBe(true);
    fx.play('place');
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('is stil na uitzetten en onthoudt dat', () => {
    const fx = TestBed.inject(Fx);
    fx.toggle();
    fx.play('win');
    expect(vibrate).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    expect(TestBed.inject(Fx).enabled()).toBe(false);
  });
});
