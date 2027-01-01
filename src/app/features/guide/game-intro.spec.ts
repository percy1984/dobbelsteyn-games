import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GAMES } from '../../core/games/game-catalog';
import { I18n } from '../../core/i18n/i18n';
import { NL } from '../../core/i18n/nl';
import { GameIntro } from './game-intro';
import { GUIDES } from './guides';

/** Alle games met een lobby; Drie op een rij heeft een eigen startscherm met uitleg. */
const SLUGS = GAMES.map((game) => game.slug).filter((slug) => slug !== 'drie-op-een-rij');

describe('GameIntro', () => {
  let fixture: ComponentFixture<GameIntro>;
  let el: HTMLElement;

  async function render(slug: string): Promise<void> {
    fixture = TestBed.createComponent(GameIntro);
    fixture.componentRef.setInput('slug', slug);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  }

  async function press(text: string): Promise<void> {
    const button = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
    expect(button, text).toBeTruthy();
    button!.click();
    await fixture.whenStable();
  }

  async function open(slug: string, button: string): Promise<void> {
    await render(slug);
    await press(button);
    await GUIDES[slug]();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(() => {
    localStorage.clear();
    // De kaartensets hoeven hier niet echt opgehaald te worden.
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(I18n).setLang('nl');
  });

  it('heeft voor elke game met een lobby een intro en een uitleg', () => {
    for (const slug of SLUGS) {
      expect(`game.${slug}.pitch` in NL, slug).toBe(true);
      expect(slug in GUIDES, slug).toBe(true);
    }
  });

  it('toont de complete regels', async () => {
    await open('hofpost', 'Alle spelregels');

    expect(el.querySelector('dg-guide-rules')?.textContent).toContain('Gravin');
  });

  for (const slug of SLUGS) {
    it(`speelt de uitleg van ${slug} tot het eind`, async () => {
      const guide = await GUIDES[slug]();
      await open(slug, 'Speel de uitleg');

      for (const [index, step] of guide.steps.entries()) {
        if (step.todo) {
          if (!guide.scene) {
            // Op de oefentafel is precies één ding aan te tikken.
            const taps = el.querySelectorAll<HTMLElement>('.thing--tap');
            expect(taps.length, `stap ${index}`).toBe(1);
            taps[0].click();
            await fixture.whenStable();
          } else {
            await press('Doe maar voor');
          }
        }
        await press(index === guide.steps.length - 1 ? 'Ik snap het!' : 'Verder');
      }

      expect(el.querySelector('dg-guide-player')).toBeNull();
    });
  }
});
