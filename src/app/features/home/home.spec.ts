import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GAMES } from '../../core/games/game-catalog';
import { NL, TranslationKey } from '../../core/i18n/nl';
import { Home } from './home';

describe('Home', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('toont een tegel per game', async () => {
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();

    const tiles = (fixture.nativeElement as HTMLElement).querySelectorAll('dg-game-tile');
    expect(tiles.length).toBe(GAMES.length);
    expect(GAMES.length).toBe(21);
  });

  it('begint met de favorieten en gaat daarna op alfabet', async () => {
    expect(await shown()).toEqual(GAMES.map((game) => game.slug));
    expect(GAMES.slice(0, 9).map((game) => game.slug)).toEqual([
      '31-en',
      'drie-op-een-rij',
      'canasta-2v2',
      'super-tic-tac-toe',
      'zesde-kaart',
      'pandatuin',
      'hofpost',
      'stad-en-kroon',
      'wolvenuur',
    ]);
    const names = GAMES.slice(9).map((game) => NL[`game.${game.slug}.name` as TranslationKey]);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'nl')));
  });

  it('toont de eigen volgorde van dit toestel, met nieuwe spellen achteraan', async () => {
    localStorage.setItem('dg.order', 'nim,bestaat-niet,mancala');

    const slugs = await shown();

    expect(slugs.slice(0, 3)).toEqual(['nim', 'mancala', '31-en']);
    expect(slugs.length).toBe(GAMES.length);
  });

  async function shown(): Promise<(string | undefined)[]> {
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    const tiles = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.tile');
    return [...tiles].map((tile) => tile.dataset['game']);
  }
});
