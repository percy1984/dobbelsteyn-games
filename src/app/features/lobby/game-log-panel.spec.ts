import { TestBed } from '@angular/core/testing';
import { GameLog } from '../../core/games/game-log';
import { I18n } from '../../core/i18n/i18n';
import { GameLogPanel } from './game-log-panel';

describe('GameLogPanel', () => {
  it('toont de meldingen met de tijd, nieuwste bovenaan', async () => {
    TestBed.configureTestingModule({ providers: [GameLog] });
    TestBed.inject(I18n).setLang('nl');
    const log = TestBed.inject(GameLog);
    log.describeWith((event) => event['text'] as string);
    const fixture = TestBed.createComponent(GameLogPanel);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Nog geen meldingen.');

    log.record({
      seq: 1,
      type: 'x',
      time: new Date(2026, 0, 2, 9, 5, 7).getTime(),
      text: 'Anna begint.',
    });
    log.record({
      seq: 2,
      type: 'x',
      time: new Date(2026, 0, 2, 21, 5, 8).getTime(),
      text: 'Bram past.',
    });
    await fixture.whenStable();

    const rows = [...el.querySelectorAll('li')].map((row) => [
      row.querySelector('time')?.textContent,
      row.querySelector('span')?.textContent,
    ]);
    expect(rows).toEqual([
      ['21:05:08', 'Bram past.'],
      ['09:05:07', 'Anna begint.'],
    ]);
  });
});
