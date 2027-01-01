import { NgComponentOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { Confetti } from '../../shared/confetti/confetti';
import { DemoTable } from './demo-table';
import { GameGuide, GuideSceneInputs, Text, say } from './guide.models';

/** De speelbare uitleg: een oefenpotje in stappen, waarin je de zetten zelf doet. */
@Component({
  selector: 'dg-guide-player',
  imports: [Confetti, DemoTable, NgComponentOutlet],
  styleUrl: './guide-player.scss',
  template: `
    <div
      class="progress"
      role="progressbar"
      aria-valuemin="1"
      [attr.aria-valuemax]="guide().steps.length"
      [attr.aria-valuenow]="index() + 1"
      [attr.aria-label]="i18n.t('guide.step', { step: index() + 1, total: guide().steps.length })"
    >
      @for (step of guide().steps; track $index) {
        <i [class.on]="$index <= index()"></i>
      }
    </div>

    <div class="scene">
      @if (guide().scene; as scene) {
        <ng-container *ngComponentOutlet="scene; inputs: sceneInputs()" />
      } @else {
        <dg-demo-table
          [rows]="rows()"
          [prompt]="step().todo ? say(step().todo!) : ''"
          (act)="act()"
        />
      }
      @if (celebrate()) {
        <dg-confetti />
      }
    </div>

    <div class="caption" [class.caption--last]="last() && !waiting()" aria-live="polite">
      <h3 #heading tabindex="-1">{{ say(step().title) }}</h3>
      <p>{{ say(acted() && step().done ? step().done! : step().text) }}</p>
      @if (waiting()) {
        <p class="todo">{{ say(step().todo!) }}</p>
      }
    </div>

    <div class="nav">
      @if (index() > 0) {
        <button class="button button--secondary" type="button" (click)="go(-1)">
          {{ i18n.t('guide.back') }}
        </button>
      }
      @if (waiting()) {
        <button class="button button--secondary" type="button" (click)="act()">
          {{ i18n.t('guide.show') }}
        </button>
      } @else if (last()) {
        <button class="button" type="button" (click)="finished.emit()">
          {{ i18n.t('guide.finish') }}
        </button>
      } @else {
        <button class="button" type="button" (click)="go(1)">{{ i18n.t('guide.next') }}</button>
      }
    </div>
    @if (last() && !waiting()) {
      <button class="link" type="button" (click)="rules.emit()">{{ i18n.t('guide.rules') }}</button>
    }
  `,
})
export class GuidePlayer {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);

  readonly guide = input.required<GameGuide>();
  readonly finished = output<void>();
  readonly rules = output<void>();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly index = signal(0);
  protected readonly step = computed(() => this.guide().steps[this.index()]);
  /** Is de opdracht van deze stap gedaan? Elke stap begint opnieuw. */
  protected readonly acted = linkedSignal({ source: this.index, computation: () => false });
  protected readonly waiting = computed(() => !!this.step().todo && !this.acted());
  protected readonly last = computed(() => this.index() === this.guide().steps.length - 1);
  protected readonly celebrate = computed(() => this.last() && this.acted());
  protected readonly rows = computed(() => {
    const { before = [], after } = this.step();
    return this.acted() && after ? after : before;
  });
  protected readonly sceneInputs = computed((): Record<keyof GuideSceneInputs, unknown> => ({
    step: this.index(),
    acted: this.acted(),
    act: this.doAct,
  }));
  private readonly doAct = (): void => this.act();

  protected say(text: Text): string {
    return say(this.i18n, text);
  }

  protected act(): void {
    if (this.waiting()) {
      this.acted.set(true);
      this.fx.play(this.last() ? 'win' : (this.step().fx ?? 'place'));
      this.focusStep();
    }
  }

  protected go(delta: 1 | -1): void {
    this.index.update((index) => index + delta);
    this.focusStep();
  }

  /** De knop waar de focus op stond kan net verdwenen zijn; ga dan verder bij de uitleg. */
  private focusStep(): void {
    this.heading().nativeElement.focus({ preventScroll: true });
  }
}
