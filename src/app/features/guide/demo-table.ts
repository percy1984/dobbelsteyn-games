import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { PlayingCard } from '../../games/cards/playing-card';
import { ChessPiece } from '../../games/chess/chess-piece';
import { Die } from '../../games/shared/die';
import { RoleEmblem } from '../../games/wolvenuur/role-emblem';
import { NumberCard } from '../../games/zesde-kaart/number-card';
import { Avatar } from '../../shared/avatar/avatar';
import { Item, Row, say } from './guide.models';

interface Thing {
  /** Verandert als er iets anders komt te liggen; dan speelt de beweging. */
  readonly id: string;
  readonly kind: string;
  readonly value: string;
  readonly mark: string;
}

/** De oefentafel van de uitleg: kaarten, stenen, stukken en borden, met één ding om aan te tikken. */
@Component({
  selector: 'dg-demo-table',
  imports: [Avatar, ChessPiece, Die, NgTemplateOutlet, NumberCard, PlayingCard, RoleEmblem],
  styleUrl: './demo-table.scss',
  template: `
    @for (row of view(); track $index) {
      <div class="group">
        @if (row.label) {
          <span class="label">{{ row.label }}</span>
        }
        <div
          class="row look-{{ row.look }}"
          [style.--cols]="row.cols"
          [style.--n]="row.things.length"
        >
          @for (thing of row.things; track thing.id) {
            @if (thing.mark === '>') {
              <button
                type="button"
                class="thing thing--tap kind-{{ thing.kind }}"
                [style.--i]="$index"
                (click)="act.emit()"
              >
                <ng-container *ngTemplateOutlet="face; context: { $implicit: thing }" /><span
                  class="sr-only"
                  >{{ prompt() }}</span
                >
              </button>
            } @else {
              <span
                aria-hidden="true"
                class="thing kind-{{ thing.kind }}"
                [class.thing--glow]="thing.mark === '*'"
                [class.thing--dim]="thing.mark === '~'"
                [style.--i]="$index"
              >
                <ng-container *ngTemplateOutlet="face; context: { $implicit: thing }" />
              </span>
            }
          }
        </div>
      </div>
    }

    <ng-template #face let-thing>
      @switch (thing.kind) {
        @case ('card') {
          <dg-card [card]="thing.value || undefined" />
        }
        @case ('die') {
          <dg-die [value]="+thing.value || null" [roll]="thing.id" />
        }
        @case ('num') {
          <dg-number-card [card]="+thing.value" />
        }
        @case ('role') {
          <dg-role-emblem [role]="thing.value" />
          <span class="name">{{ i18n.text('game.wolvenuur.role.' + thing.value) }}</span>
        }
        @case ('piece') {
          @if (thing.value) {
            <dg-chess-piece [color]="thing.value[0]" [kind]="thing.value[1]" />
          }
        }
        @case ('who') {
          <dg-avatar [name]="thing.value" />
          <span class="name">{{ thing.value }}</span>
        }
        @case ('pit') {
          @for (seed of seeds(thing.value); track $index) {
            <i class="seed seed--{{ $index % 4 }}"></i>
          }
          <b>{{ thing.value }}</b>
        }
        @case ('mark') {
          @if (thing.value === 'X') {
            <svg viewBox="0 0 40 40"><path d="M9 9l22 22M31 9L9 31" /></svg>
          } @else if (thing.value === 'O') {
            <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11.500" /></svg>
          }
        }
        @case ('match') {
          <i class="match" [class.match--burnt]="thing.value === '0'"></i>
        }
        @case ('peg') {
          <i class="peg peg--{{ thing.value }}"></i>
        }
        @case ('cup') {
          <i class="cup"></i>
        }
        @case ('gold') {
          <i class="coin">{{ thing.value }}</i>
        }
        @default {
          {{ thing.value }}
        }
      }
    </ng-template>
  `,
})
export class DemoTable {
  protected readonly i18n = inject(I18n);
  readonly rows = input.required<readonly Row[]>();
  /** Het label van wat je kunt aantikken. */
  readonly prompt = input('');
  readonly act = output<void>();

  protected readonly view = computed(() =>
    this.rows().map((row) => ({
      look: row.look ?? 'plain',
      cols: row.cols,
      label: row.label ? say(this.i18n, row.label) : '',
      things: row.items.map((item, index) => this.parse(item, index)),
    })),
  );

  protected seeds(count: string): readonly number[] {
    return Array.from({ length: Math.min(Number(count), 12) }, (_, index) => index);
  }

  private parse(item: Item, index: number): Thing {
    if (typeof item !== 'string') {
      const value = say(this.i18n, item.text);
      return { id: `${index} ${value}`, kind: 'text', value, mark: item.mark ?? '' };
    }
    const [, mark, kind, value] = /^([>*~]?)(\w+):(.*)$/.exec(item) ?? ['', '', 'text', item];
    return { id: `${index} ${kind}:${value}`, kind, value, mark };
  }
}
