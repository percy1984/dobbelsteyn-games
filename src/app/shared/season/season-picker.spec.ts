import { ComponentFixture, TestBed } from '@angular/core/testing';
import { THEMES } from '../../core/season/calendar';
import { EN } from '../../core/i18n/en';
import { I18n } from '../../core/i18n/i18n';
import { NL } from '../../core/i18n/nl';
import { Season } from '../../core/season/season';
import { SEASON_ART } from './season-art.data';
import { SEASON_LOOKS } from './season-looks';
import { SeasonPicker } from './season-picker';

describe('SeasonPicker', () => {
  let fixture: ComponentFixture<SeasonPicker>;
  let el: HTMLElement;
  let season: Season;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.inject(I18n).setLang('nl');
    season = TestBed.inject(Season);
    season.today.set(Date.UTC(2027, 11, 20) / 86_400_000);
    fixture = TestBed.createComponent(SeasonPicker);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  });

  async function press(text: string): Promise<void> {
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click();
    await fixture.whenStable();
  }

  it('laat een ander thema kiezen en weer terug naar dat van de datum', async () => {
    expect(el.querySelector('[aria-pressed="true"]')?.textContent).toContain('Kerst');

    await press('Pasen');
    expect(season.look()).toBe('pasen');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('wisselt het weer vanzelf');

    await press('Terug naar Kerst');
    expect(season.look()).toBe('kerst');
  });

  it('zet vanzelf wisselen uit en een feest uit', async () => {
    const [auto] = el.querySelectorAll<HTMLInputElement>('input');
    auto.click();
    await fixture.whenStable();
    expect(season.auto()).toBe(false);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Blijft op Kerst');
    auto.click();

    const row = [...el.querySelectorAll('details label')].find((label) =>
      label.textContent?.includes('Kerst'),
    )!;
    expect(row.textContent).toContain('6 december t/m 26 december');
    row.querySelector('input')!.click();
    await fixture.whenStable();
    expect(season.look()).toBe('herfst');
  });

  it('vertelt dat Wapenstilstand alleen komt als Sint-Maarten uit staat', () => {
    expect(el.querySelector('details')?.textContent).toContain(
      '11 november, als Sint-Maarten uit staat',
    );
  });

  it('heeft voor elk thema teksten en bestaande tekeningen', () => {
    for (const theme of THEMES) {
      for (const key of [`season.${theme}.name`, `season.${theme}.greeting`]) {
        expect(key in NL && key in EN, key).toBe(true);
      }
      const { garland, drift, props, hat } = SEASON_LOOKS[theme];
      for (const name of [...garland, ...drift, ...props, hat]) {
        expect(SEASON_ART[name], name).toBeTruthy();
      }
    }
  });
});
