import { Component, computed, input } from '@angular/core';
import { SIDE, center, hexagon, parseGoal } from './garden';
import { GardenIcon } from './garden-icon';

/** Het plaatje van een opdracht. Alleen beeld: de tekst komt van de ouder. */
@Component({
  selector: 'dg-goal-picture',
  imports: [GardenIcon],
  host: { 'aria-hidden': 'true' },
  styleUrl: './goal-picture.scss',
  template: `
    @if (pattern(); as pattern) {
      <svg [attr.viewBox]="pattern.box">
        @for (cell of pattern.cells; track cell.points) {
          <polygon [attr.class]="'fill-' + cell.color" [attr.points]="cell.points" />
        }
      </svg>
    } @else if (garden(); as garden) {
      <span class="garden">
        @if (garden.count > 1) {
          <span>{{ garden.count }}x</span>
        }
        <span class="stack">
          @for (part of garden.parts; track $index) {
            <span class="part part-{{ garden.color }}"></span>
          }
        </span>
        @if (garden.icon) {
          <dg-garden-icon [name]="garden.icon" />
        } @else if (garden.plain) {
          <span class="plain"></span>
        }
      </span>
    } @else {
      <span class="eats">
        <dg-garden-icon name="panda" />
        @for (color of eats(); track $index) {
          <span class="part part-{{ color }}"></span>
        }
      </span>
    }
  `,
})
export class GoalPicture {
  readonly goal = input.required<string>();
  private readonly parsed = computed(() => parseGoal(this.goal()));

  protected readonly pattern = computed(() => {
    const goal = this.parsed();
    if (goal.kind !== 'plots') {
      return null;
    }
    const cells = goal.cells.map((cell) => ({ ...cell, ...center(cell.at) }));
    const left = Math.min(...cells.map((cell) => cell.x)) - SIDE;
    const top = Math.min(...cells.map((cell) => cell.y)) - SIDE;
    const width = Math.max(...cells.map((cell) => cell.x)) + SIDE - left;
    const height = Math.max(...cells.map((cell) => cell.y)) + SIDE - top;
    return {
      box: `${left} ${top} ${width} ${height}`,
      cells: cells.map(({ x, y, color }) => ({ color, points: hexagon(x, y, SIDE - 3) })),
    };
  });
  protected readonly garden = computed(() => {
    const goal = this.parsed();
    if (goal.kind !== 'garden') {
      return null;
    }
    const { improvement } = goal;
    return {
      ...goal,
      parts: Array.from({ length: goal.height }),
      icon: improvement === 'none' || improvement === 'any' ? null : improvement,
      plain: improvement === 'none',
    };
  });
  protected readonly eats = computed(() => {
    const goal = this.parsed();
    return goal.kind === 'panda' ? goal.eats : [];
  });
}
