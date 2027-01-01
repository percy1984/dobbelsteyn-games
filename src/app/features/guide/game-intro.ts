import { Component, computed, inject, input, signal } from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { Modal } from '../../shared/modal/modal';
import { GameGuide } from './guide.models';
import { GuidePlayer } from './guide-player';
import { GuideRules } from './guide-rules';
import { GUIDES } from './guides';

/**
 * Waar gaat dit spel over? Een pakkende intro met twee knoppen: de speelbare uitleg en alle regels.
 * In de wachtkamer (`compact`) alleen de knoppen.
 */
@Component({
  selector: 'dg-game-intro',
  imports: [GuidePlayer, GuideRules, Modal],
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0 0 0.875rem;
      font-size: 1.125rem;
      font-weight: 600;
      line-height: 1.45;
      text-wrap: pretty;
    }
    .alert {
      margin: 0.75rem 0 0;
    }
    .actions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
      gap: 0.625rem;
    }
    .button {
      gap: 0.5rem;
      padding-inline: 0.625rem;
    }
    svg {
      flex: none;
      inline-size: 1.375rem;
      block-size: 1.375rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  template: `
    @if (!compact()) {
      <p>{{ pitch() }}</p>
    }
    @if (available()) {
      <div class="actions">
        <button class="button button--secondary" type="button" (click)="show('play')">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M9 11V5.500a1.500 1.500 0 0 1 3 0V11l5 1.200q2 .6 1.700 2.600L18 20h-7l-4-5q-.7-1.600 1-1.800L9 14z"
            />
            <path d="M5.500 7.500a5 5 0 0 1 10 0" />
          </svg>
          {{ i18n.t('guide.play') }}
        </button>
        <button class="button button--secondary" type="button" (click)="show('rules')">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 6q-3-2-8-2v14q5 0 8 2 3-2 8-2V4q-5 0-8 2zm0 0v14" />
          </svg>
          {{ i18n.t('guide.rules') }}
        </button>
      </div>
      @if (failed()) {
        <p class="alert" role="alert">{{ i18n.t('guide.error') }}</p>
      }
      @if (guide(); as guide) {
        <dg-modal
          [title]="i18n.t('guide.play.title', { game: name() })"
          [open]="open() === 'play'"
          (closed)="open.set(null)"
        >
          @if (open() === 'play') {
            <dg-guide-player
              [guide]="guide"
              (finished)="open.set(null)"
              (rules)="open.set('rules')"
            />
          }
        </dg-modal>
        <dg-modal
          [title]="i18n.t('guide.rules.title', { game: name() })"
          [open]="open() === 'rules'"
          (closed)="open.set(null)"
        >
          @if (open() === 'rules') {
            <dg-guide-rules [rules]="guide.rules" />
          }
        </dg-modal>
      }
    }
  `,
})
export class GameIntro {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);

  readonly slug = input.required<string>();
  readonly compact = input(false);

  protected readonly name = computed(() => this.i18n.gameName(this.slug()));
  protected readonly pitch = computed(() => this.i18n.text(`game.${this.slug()}.pitch`));
  protected readonly available = computed(() => this.slug() in GUIDES);
  protected readonly guide = signal<GameGuide | null>(null);
  protected readonly open = signal<'play' | 'rules' | null>(null);
  protected readonly failed = signal(false);

  protected async show(what: 'play' | 'rules'): Promise<void> {
    this.failed.set(false);
    try {
      this.guide.set(await GUIDES[this.slug()]());
      this.fx.play('pop');
      this.open.set(what);
    } catch {
      this.failed.set(true);
    }
  }
}
