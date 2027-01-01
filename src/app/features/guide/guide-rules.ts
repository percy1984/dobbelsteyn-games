import { Component, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { RuleBlock, RuleTerm, Text, say } from './guide.models';

/** De complete spelregels, in korte blokken. */
@Component({
  selector: 'dg-guide-rules',
  styles: `
    :host {
      display: grid;
      gap: 0.75rem;
    }
    section {
      padding: 0.875rem 1rem;
      border-radius: 1.125rem;
      background: rgb(0 0 0 / 0.22);
    }
    h3 {
      margin: 0 0 0.375rem;
      color: var(--dg-accent);
      font-size: 1.1875rem;
    }
    p,
    dl,
    dd {
      margin: 0;
      line-height: 1.5;
    }
    p + p,
    p + dl,
    dl + p,
    dl + dl {
      margin-top: 0.5rem;
    }
    dt {
      font-weight: 800;
    }
  `,
  template: `
    @for (block of rules(); track $index) {
      <section>
        <h3>{{ say(block.title) }}</h3>
        @for (line of block.lines; track $index) {
          @if (isTerm(line)) {
            <dl>
              <dt>{{ say(line.term) }}</dt>
              <dd>{{ say(line.text) }}</dd>
            </dl>
          } @else {
            <p>{{ say(line) }}</p>
          }
        }
      </section>
    }
  `,
})
export class GuideRules {
  private readonly i18n = inject(I18n);
  readonly rules = input.required<readonly RuleBlock[]>();

  protected say(text: Text): string {
    return say(this.i18n, text);
  }

  protected isTerm(line: RuleBlock['lines'][number]): line is RuleTerm {
    return typeof line === 'object' && 'term' in line;
  }
}
