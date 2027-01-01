import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Fx } from '../../../core/fx/fx';
import { I18n } from '../../../core/i18n/i18n';
import { ACTIONS, Action, Plot } from '../../../games/pandatuin/garden';
import { GardenArt } from '../../../games/pandatuin/garden-art';
import { GardenMap, MapTarget } from '../../../games/pandatuin/garden-map';
import { GoalPicture } from '../../../games/pandatuin/goal-picture';
import { GuideSceneInputs } from '../guide.models';

const GOAL = 'panda-green-1';
const WEATHER = ['sun', 'rain', 'wind', 'storm', 'clouds', 'choice'] as const;

interface Garden {
  readonly plots: readonly Plot[];
  readonly channels: readonly string[];
  readonly gardener: string;
  readonly panda: string;
  readonly eaten: number;
}

const green = (at: string, bamboo: number): Plot => ({
  at,
  bamboo,
  color: 'green',
  improvement: null,
});
const yellow = (bamboo: number): Plot => ({
  at: '1,1',
  bamboo,
  color: 'yellow',
  improvement: null,
});
const start = { channels: [], gardener: '0,0', panda: '0,0', eaten: 0 };
const first = ['0,1|1,0'];
const both = [...first, '1,0|1,1'];

/** De tuin na elke gedane stap; klopt met de echte spelregels. */
const AFTER: readonly Garden[] = [
  { ...start, plots: [green('0,1', 1)] },
  { ...start, plots: [green('0,1', 1), green('1,0', 1)] },
  { ...start, plots: [green('0,1', 2), green('1,0', 2)], gardener: '1,0' },
  { ...start, plots: [green('0,1', 2), green('1,0', 2)], gardener: '1,0' },
  { ...start, plots: [green('0,1', 1), green('1,0', 2)], gardener: '1,0', panda: '0,1', eaten: 1 },
  {
    plots: [green('0,1', 1), green('1,0', 2), yellow(1)],
    channels: both,
    gardener: '1,0',
    panda: '0,1',
    eaten: 1,
  },
  {
    plots: [green('0,1', 1), green('1,0', 1), yellow(1)],
    channels: both,
    gardener: '1,0',
    panda: '1,0',
    eaten: 2,
  },
  {
    plots: [green('0,1', 1), green('1,0', 1), yellow(1)],
    channels: both,
    gardener: '1,0',
    panda: '1,0',
    eaten: 0,
  },
];
/** Voor het kanaal ligt er intussen een droog perceel, en een eerste stuk kanaal. */
const DRY: Garden = {
  ...AFTER[4],
  plots: [...AFTER[4].plots, yellow(0)],
  channels: first,
};

/** Welke actie en plek een stap vraagt. */
const TASKS: Readonly<Record<number, readonly [Action, string]>> = {
  1: ['plots', '1,0'],
  2: ['gardener', '1,0'],
  4: ['panda', '0,1'],
  5: ['channel', '1,0|1,1'],
  6: ['panda', '1,0'],
};
/** Wat er deze beurt al gedaan is. */
const USED: Readonly<Record<number, readonly Action[]>> = { 2: ['plots'], 5: ['panda'] };

/** Oefenen met Pandatuin: dezelfde tuin als in het spel, met per stap één ding om te doen. */
@Component({
  selector: 'dg-pandatuin-scene',
  imports: [GardenArt, GardenMap, GoalPicture],
  styleUrl: './pandatuin-scene.scss',
  template: `
    @if (step() === 0 || step() === 7) {
      <div class="middle">
        <button
          type="button"
          class="goal"
          [class.goal--open]="step() === 7 || acted()"
          [class.goal--done]="step() === 7 && acted()"
          [class.tap]="!acted()"
          [disabled]="acted()"
          (click)="act()()"
        >
          @if (step() === 7 || acted()) {
            <dg-goal-picture [goal]="goal" />
            <b aria-hidden="true">2</b>
          } @else {
            <dg-garden-art name="goal" />
          }
          <span class="sr-only">{{ i18n.t('game.pandatuin.action.goal') }}</span>
        </button>
        @if (step() === 7 && acted()) {
          <strong class="points" aria-hidden="true">+2</strong>
        }
      </div>
    } @else if (step() === 3) {
      <div class="middle" [attr.tabindex]="acted() ? 0 : null">
        @if (acted()) {
          <ul class="weather">
            @for (face of weather; track face) {
              <li [class.now]="face === 'sun'">
                <dg-garden-art [name]="face" />
                <span
                  ><b>{{ i18n.text('game.pandatuin.weather.' + face) }}</b
                  >: {{ i18n.text('game.pandatuin.weather.' + face + '.help') }}</span
                >
              </li>
            }
          </ul>
        } @else {
          <button
            type="button"
            class="die tap"
            [attr.aria-label]="i18n.t('guide.roll')"
            (click)="act()()"
          >
            <dg-garden-art name="choice" />
          </button>
        }
      </div>
    } @else {
      <dg-garden-map
        [label]="i18n.t('game.pandatuin.map')"
        [zoomIn]="i18n.t('game.pandatuin.zoomIn')"
        [zoomOut]="i18n.t('game.pandatuin.zoomOut')"
        [plots]="garden().plots"
        [channels]="garden().channels"
        [gardener]="garden().gardener"
        [panda]="garden().panda"
        [targets]="targets()"
        (pick)="act()()"
      />
      @if (garden().eaten; as eaten) {
        <span class="eaten" aria-hidden="true"> <dg-garden-art name="panda" /> {{ eaten }}/2 </span>
      }
      <div class="actions" role="group" [attr.aria-label]="i18n.t('game.pandatuin.actions')">
        @for (action of actions; track action) {
          <button
            type="button"
            [class.tap]="action === task()![0] && !armed() && !acted()"
            [class.used]="used(action)"
            [attr.aria-pressed]="armed() && action === task()![0]"
            [disabled]="acted() || action !== task()![0]"
            (click)="arm()"
          >
            <dg-garden-art [name]="action" />
            {{ i18n.text('game.pandatuin.action.' + action) }}
          </button>
        }
      </div>
    }
  `,
})
export class PandatuinScene {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);

  readonly step = input.required<GuideSceneInputs['step']>();
  readonly acted = input.required<GuideSceneInputs['acted']>();
  readonly act = input.required<GuideSceneInputs['act']>();

  protected readonly goal = GOAL;
  protected readonly weather = WEATHER;
  protected readonly actions = ACTIONS;
  protected readonly task = computed(() => TASKS[this.step()]);
  /** Is de actie onderin gekozen? Dan licht de plek in de tuin op. */
  protected readonly armed = linkedSignal({ source: this.step, computation: () => false });
  protected readonly garden = computed(() => {
    const step = this.step();
    return this.acted() ? AFTER[step] : step === 5 ? DRY : AFTER[step - 1];
  });
  protected readonly targets = computed((): readonly MapTarget[] => {
    const task = this.task();
    return task && this.armed() && !this.acted()
      ? [{ id: task[1], label: this.i18n.text(`game.pandatuin.action.${task[0]}`) }]
      : [];
  });

  protected arm(): void {
    this.armed.set(true);
    this.fx.play('tap');
  }

  protected used(action: Action): boolean {
    return (
      (USED[this.step()] ?? []).includes(action) || (this.acted() && action === this.task()[0])
    );
  }
}
