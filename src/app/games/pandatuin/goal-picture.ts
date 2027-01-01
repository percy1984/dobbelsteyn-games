import { Component, computed, input } from '@angular/core';
import { SIDE, center, hexagon, parseGoal } from './garden';
import { GardenArt } from './garden-art';

/** Het plaatje van een opdracht. Alleen beeld: de tekst komt van de ouder. */
@Component({
  selector: 'dg-goal-picture',
  imports: [GardenArt],
  host: { 'aria-hidden': 'true' },
  styleUrl: './goal-picture.scss',
  template: `
    @if (pattern(); as pattern) {
      <svg [attr.viewBox]="pattern.box">
        @for (cell of pattern.cells; track cell.points) {
          <g [attr.class]="'cell cell--' + cell.color">
            <polygon class="cell__side" [attr.points]="cell.points" />
            <polygon class="cell__top" [attr.points]="cell.points" />
          </g>
        }
      </svg>
    } @else if (garden(); as garden) {
      <span class="garden">
        @if (garden.count > 1) {
          <span class="times">{{ garden.count }}x</span>
        }
        <span class="stack">
          @for (part of garden.parts; track $index) {
            <span class="part part-{{ garden.color }}"></span>
          }
        </span>
        @if (garden.icon) {
          <dg-garden-art [name]="garden.icon" />
        } @else if (garden.plain) {
          <span class="plain"></span>
        }
      </span>
    } @else {
      <span class="eats">
        <dg-garden-art name="panda" />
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
    const height = Math.max(...cells.map((cell) => cell.y)) + SIDE - top + 14;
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
