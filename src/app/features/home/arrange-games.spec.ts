import { TestBed } from '@angular/core/testing';
import { GAMES } from '../../core/games/game-catalog';
import { PlayerPrefs } from '../../core/player/player-prefs';
import { ArrangeGames } from './arrange-games';

describe('ArrangeGames', () => {
  beforeEach(() => localStorage.clear());

  it('verplaatst een spel met de pijltjes, bewaart dat en zet het ook weer terug', async () => {
    const fixture = TestBed.createComponent(ArrangeGames);
    fixture.componentRef.setInput('games', GAMES.slice(0, 3));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const [a, b, c] = GAMES.map((game) => game.slug);

    // Het eerste spel kan niet eerder.
    el.querySelectorAll<HTMLButtonElement>('.arrows button')[0].click();
    expect(localStorage.getItem('dg.order')).toBeNull();

    el.querySelectorAll<HTMLButtonElement>('.arrows button')[1].click();
    await fixture.whenStable();
    expect(localStorage.getItem('dg.order')).toBe([b, a, c].join(','));

    el.querySelector<HTMLButtonElement>('.bar button')!.click();
    expect(TestBed.inject(PlayerPrefs).gameOrder()).toEqual([]);
  });
});
