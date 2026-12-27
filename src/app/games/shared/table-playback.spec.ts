import { Component, computed, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GamePlayback } from '../../core/games/game-playback';
import { GameEvent } from '../../core/lobby/lobby.models';
import { TablePlayback } from './table-playback';

@Component({ selector: 'dg-test-table', template: `{{ playback.table() }}` })
class TestTable {
  readonly events = input<readonly GameEvent[]>([]);
  readonly view = input(0);
  readonly finished: [number, number][] = [];
  readonly playback = new TablePlayback<number>(
    this.events,
    computed(() => this.view()),
    async () => {
      this.playback.update((value) => value + 1);
      await this.playback.pause(100);
    },
    (before, after) => this.finished.push([before, after]),
  );
}

describe('TablePlayback', () => {
  const events = (count: number): GameEvent[] =>
    Array.from({ length: count }, (_, i) => ({ seq: i + 1, type: 'stap' }));

  async function render(count: number) {
    TestBed.configureTestingModule({ providers: [GamePlayback] });
    const fixture = TestBed.createComponent(TestTable);
    fixture.componentRef.setInput('events', events(count));
    fixture.componentRef.setInput('view', count);
    await fixture.whenStable();
    vi.useFakeTimers();
    return {
      fixture,
      update: (next: number) => {
        fixture.componentRef.setInput('events', events(next));
        fixture.componentRef.setInput('view', next);
        fixture.detectChanges();
      },
      value: () => fixture.componentInstance.playback.table(),
      busy: () => TestBed.inject(GamePlayback).busy(),
    };
  }

  afterEach(() => vi.useRealTimers());

  it('speelt bij binnenkomst niets af', async () => {
    const { value, busy } = await render(3);

    expect(value()).toBe(3);
    expect(busy()).toBe(false);
  });

  it('speelt een lange reeks sneller af, en het einde weer gewoon', async () => {
    const { value, busy, update } = await render(1);
    update(101);
    await vi.advanceTimersByTimeAsync(39 * 10);
    expect(value()).toBe(41);
    await vi.advanceTimersByTimeAsync(30 * 35);
    expect(value()).toBe(71);
    await vi.advanceTimersByTimeAsync(3050);
    expect(busy()).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(busy()).toBe(false);
  });

  it('speelt ook af wat tijdens het afspelen binnenkomt', async () => {
    const { value, busy, update, fixture } = await render(1);
    update(3);
    expect(value()).toBe(2);
    await vi.advanceTimersByTimeAsync(50);
    update(4);
    expect(value()).toBe(2);
    await vi.advanceTimersByTimeAsync(50);
    expect(value()).toBe(3);
    await vi.advanceTimersByTimeAsync(100);
    expect(value()).toBe(4);
    expect(busy()).toBe(true);
    await vi.advanceTimersByTimeAsync(100);

    expect(busy()).toBe(false);
    expect(fixture.componentInstance.finished).toEqual([[1, 4]]);
  });
});
