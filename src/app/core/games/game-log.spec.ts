import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GameLog } from './game-log';

describe('GameLog', () => {
  beforeEach(() => sessionStorage.clear());

  function setup(): GameLog {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameLog] });
    const log = TestBed.inject(GameLog);
    log.describeWith((entry) => entry['text'] as string);
    log.open('ABCD');
    return log;
  }
  const event = (seq: number, time: number, text: string) => ({ seq, time, type: 'x', text });
  const texts = (log: GameLog) => log.entries().map((entry) => entry.text);

  it('bewaart meldingen op volgorde, elke gebeurtenis een keer en zonder lege regels', () => {
    const log = setup();
    log.record(event(2, 200, 'twee'));
    log.record(event(1, 100, 'een'));
    log.record(event(2, 200, 'twee'));
    log.record(event(3, 300, ''));
    expect(texts(log)).toEqual(['een', 'twee']);
  });

  it('staat er na verversen nog, per lobby', () => {
    const log = setup();
    log.record(event(1, 100, 'een'));
    TestBed.tick();
    const again = setup();
    expect(texts(again)).toEqual(['een']);
    again.open('WXYZ');
    expect(texts(again)).toEqual([]);
  });

  it('begint leeg bij een nieuw spel in dezelfde lobby', () => {
    const log = setup();
    log.record(event(1, 100, 'oud een'));
    log.record(event(5, 500, 'oud vijf'));
    log.record(event(1, 900, 'nieuw een'));
    expect(texts(log)).toEqual(['nieuw een']);
    log.record(event(3, 950, 'nieuw drie'));
    log.record(event(2, 990, 'weer nieuw'));
    expect(texts(log)).toEqual(['weer nieuw']);
  });

  it('werkt ook met kapotte opslag', () => {
    sessionStorage.setItem('dg.log.ABCD', '{kapot');
    expect(texts(setup())).toEqual([]);
  });

  it('gaat mee met een andere taal', () => {
    const log = setup();
    const lang = signal('nl');
    log.describeWith((entry) => `${lang()} ${entry['text'] as string}`);
    log.record(event(1, 100, 'een'));
    expect(texts(log)).toEqual(['nl een']);
    lang.set('en');
    expect(texts(log)).toEqual(['en een']);
  });
});
