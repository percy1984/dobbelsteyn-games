import { Component, input } from '@angular/core';
import { Building } from './city-cards';
import { CityEmblem } from './city-emblem';
import { CityRoleCard } from './city-role-card';
import { CityTile } from './city-tile';

/** Wat er midden op tafel gebeurt. Een nieuwe `key` speelt de beweging opnieuw af. */
export interface Scene {
  readonly key: number;
  readonly kind:
    'role' | 'call' | 'murder' | 'steal' | 'built' | 'destroyed' | 'gold' | 'cards' | 'crown';
  readonly role?: number;
  readonly card?: Building;
  readonly amount?: number;
}

/** Het midden van de tafel: de geroepen rol, het nieuwe gebouw of een greep in de schatkist. Alleen beeld. */
@Component({
  selector: 'dg-city-scene',
  imports: [CityEmblem, CityRoleCard, CityTile],
  host: { 'aria-hidden': 'true' },
  styleUrl: './city-scene.scss',
  template: `
    @for (now of [scene()]; track now.key) {
      <div class="scene scene--{{ now.kind }}">
        <span class="rays"></span>
        @switch (now.kind) {
          @case ('gold') {
            <span class="coins">
              @for (coin of coins; track coin) {
                <i [style.--i]="coin"></i>
              }
            </span>
            <b class="amount">+{{ now.amount }}</b>
          }
          @case ('cards') {
            <dg-city-role-card class="figure figure--back" [role]="0" />
            <dg-city-role-card class="figure" [role]="0" />
            @if (now.amount) {
              <b class="amount">{{ now.amount }}</b>
            }
          }
          @case ('crown') {
            <dg-city-emblem class="crown" kind="crown" />
          }
          @default {
            @if (now.card; as card) {
              <dg-city-tile class="figure" [card]="card" />
            } @else {
              <dg-city-role-card class="figure" [role]="now.role ?? 0" />
            }
            @if (now.kind === 'murder' || now.kind === 'destroyed') {
              <svg class="slash" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
                <path d="M6 78Q52 44 96 14 60 58 6 78z" />
              </svg>
            }
            @if (now.kind === 'steal') {
              <span class="coins">
                @for (coin of coins; track coin) {
                  <i [style.--i]="coin"></i>
                }
              </span>
            }
          }
        }
      </div>
    }
  `,
})
export class CityScene {
  readonly scene = input.required<Scene>();
  protected readonly coins = [0, 1, 2, 3, 4, 5, 6];
}
