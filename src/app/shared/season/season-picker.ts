import { Component, computed, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Day, EVENTS, Look, SEASONS, Theme, dateOf, nextPeriod } from '../../core/season/calendar';
import { Season } from '../../core/season/season';
import { SeasonArt, SeasonWardrobe } from './season-art';

/** De themakiezer: meegaan met de datum, zelf een thema kiezen, en thema's die je niet wilt uitzetten. */
@Component({
  selector: 'dg-season-picker',
  imports: [SeasonArt],
  styleUrl: './season-picker.scss',
  template: `
    <label class="switch">
      <span>{{ i18n.t('season.auto') }}</span>
      <input
        type="checkbox"
        role="switch"
        [checked]="season.auto()"
        (change)="season.setAuto(!season.auto())"
      />
    </label>
    <p class="status" role="status">{{ status() }}</p>
    @if (season.auto() && season.picked() !== null) {
      <button type="button" class="button button--small" (click)="season.follow()">
        {{ i18n.t('season.back', { theme: name(season.scheduled()) }) }}
      </button>
    }

    <h3 id="season-pick">{{ i18n.t('season.pick') }}</h3>
    <div class="themes" role="group" aria-labelledby="season-pick">
      @for (look of looks; track look) {
        <button
          type="button"
          class="theme"
          [attr.aria-pressed]="season.look() === look"
          (click)="season.pick(look)"
        >
          @if (wardrobe.looks()?.[look]; as dressed) {
            <dg-season-art [name]="dressed.props[1]" />
          } @else {
            <i class="none" aria-hidden="true"></i>
          }
          <span>{{ name(look) }}</span>
        </button>
      }
    </div>

    <details>
      <summary>{{ i18n.t('season.allow') }}</summary>
      <p class="status">{{ i18n.t('season.allow.hint') }}</p>
      @for (row of periods(); track row.theme) {
        <label class="switch">
          <span>
            {{ name(row.theme) }}
            <small>{{ row.range }}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            [checked]="!season.off().includes(row.theme)"
            (change)="season.allow(row.theme, season.off().includes(row.theme))"
          />
        </label>
      }
    </details>
  `,
})
export class SeasonPicker {
  protected readonly i18n = inject(I18n);
  protected readonly season = inject(Season);
  protected readonly wardrobe = inject(SeasonWardrobe);

  protected readonly looks: readonly Look[] = [...SEASONS, ...EVENTS, 'geen'];

  protected readonly status = computed(() => {
    const theme = this.name(this.season.look());
    if (!this.season.auto()) {
      return this.i18n.t('season.fixed', { theme });
    }
    if (this.season.picked() !== null) {
      return this.i18n.t('season.picked', { theme });
    }
    return this.season.look() === 'geen'
      ? this.i18n.t('season.now.none')
      : this.i18n.t('season.now', { theme });
  });

  /** Wanneer elk thema (weer) langskomt, op volgorde van de kalender. */
  protected readonly periods = computed(() => {
    const format = new Intl.DateTimeFormat(this.i18n.lang(), {
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
    const text = (day: Day): string => format.format(dateOf(day));
    return [...EVENTS, ...SEASONS].map((theme: Theme) => {
      const [from, to] = nextPeriod(theme, this.season.today());
      const range =
        from === to ? text(from) : this.i18n.t('season.range', { from: text(from), to: text(to) });
      return {
        theme,
        // Deze twee vallen op dezelfde dag, zie de kalender.
        range:
          theme === 'wapenstilstand'
            ? this.i18n.t('season.instead', { date: range, theme: this.name('sint-maarten') })
            : range,
      };
    });
  });

  protected name(look: Look): string {
    return this.i18n.text(`season.${look}.name`);
  }
}
