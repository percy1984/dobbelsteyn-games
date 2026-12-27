import { Component, computed, inject } from '@angular/core';
import { GameLog } from '../../core/games/game-log';
import { I18n } from '../../core/i18n/i18n';

/** Het log naast het spel: alle meldingen met de tijd, nieuwste bovenaan. */
@Component({
  selector: 'dg-game-log',
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-block-size: 0;
      padding: 0.75rem;
      border: 1px solid var(--dg-border);
      border-radius: 1rem;
      background: var(--dg-surface);
    }
    h2 {
      margin: 0 0 0.5rem;
      font-size: 1.125rem;
    }
    .entries {
      flex: 1 1 0;
      min-block-size: 0;
      overflow-y: auto;
      border-radius: 0.25rem;

      &:focus-visible {
        outline: 3px solid var(--dg-focus);
        outline-offset: 2px;
      }
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.5rem;
      padding-block: 0.25rem;
      border-bottom: 1px solid var(--dg-border);
      font-size: 0.875rem;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    time,
    p {
      margin: 0;
      color: var(--dg-muted);
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <h2 id="game-log-title">{{ i18n.t('log.title') }}</h2>
    <!-- Bereikbaar met het toetsenbord, om te kunnen scrollen. Geen aria-live: het spel leest zelf voor. -->
    <div class="entries" role="group" tabindex="0" aria-labelledby="game-log-title">
      <ol reversed>
        @for (entry of entries(); track entry.seq) {
          <li>
            <time [attr.datetime]="entry.iso">{{ entry.clock }}</time>
            <span>{{ entry.text }}</span>
          </li>
        }
      </ol>
      @if (entries().length === 0) {
        <p>{{ i18n.t('log.empty') }}</p>
      }
    </div>
  `,
})
export class GameLogPanel {
  protected readonly i18n = inject(I18n);
  private readonly log = inject(GameLog);

  protected readonly entries = computed(() => {
    const format = new Intl.DateTimeFormat(this.i18n.lang(), {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    return [...this.log.entries()].reverse().map((entry) => ({
      ...entry,
      iso: new Date(entry.time).toISOString(),
      clock: format.format(entry.time),
    }));
  });
}
