import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Fx } from '../../../core/fx/fx';
import { I18n } from '../../../core/i18n/i18n';
import { Building, ROLES } from '../../../games/stad-en-kroon/city-cards';
import { CityRoleCard } from '../../../games/stad-en-kroon/city-role-card';
import { CityTile } from '../../../games/stad-en-kroon/city-tile';
import { GuideSceneInputs } from '../guide.models';

const MERCHANT = 6;
const BUILT: Building = 'markthal';
const HAND: readonly Building[] = ['burcht', BUILT, 'kapel'];
const FULL: readonly Building[] = [
  'landgoed',
  'slot',
  'abdij',
  'markthal',
  'herberg',
  'burcht',
  'sterrenwacht',
];
/** Je goud voor en na elke stap. */
const GOLD: Readonly<Record<number, readonly [number, number]>> = {
  2: [2, 5],
  3: [5, 3],
  4: [3, 5],
};

/** Oefenen met Stad en Kroon: een ronde als Koopman, alle rollen en het tellen van een volle stad. */
@Component({
  selector: 'dg-stad-en-kroon-scene',
  imports: [CityRoleCard, CityTile],
  styleUrl: './stad-en-kroon-scene.scss',
  template: `
    @switch (step()) {
      @case (0) {
        @if (acted()) {
          <div class="one"><dg-city-role-card [role]="merchant" /></div>
        } @else {
          <div class="roles roles--three">
            @for (role of [2, 4, 6]; track role) {
              <button type="button" [class.tap]="role === merchant" (click)="choose(role)">
                <dg-city-role-card [role]="role" />
              </button>
            }
          </div>
          <p class="note" aria-live="polite">{{ effect() }}</p>
        }
      }
      @case (1) {
        <div class="roles" [class.roles--called]="acted()">
          @for (role of roles; track role) {
            <span
              [class.past]="acted() && role < merchant"
              [class.now]="acted() && role === merchant"
              [style.--i]="role"
            >
              <dg-city-role-card [role]="acted() && role <= merchant ? role : 0" />
            </span>
          }
        </div>
        @if (!acted()) {
          <button type="button" class="button tap" (click)="act()()">
            {{ i18n.t('guide.call') }}
          </button>
        }
      }
      @case (5) {
        <div class="roles">
          @for (role of roles; track role) {
            <button type="button" [attr.aria-pressed]="shown() === role" (click)="choose(role)">
              <dg-city-role-card [role]="role" />
            </button>
          }
        </div>
        <p class="note" aria-live="polite">{{ effect() }}</p>
      }
      @case (6) {
        <div class="city city--full">
          @for (card of full; track card) {
            <dg-city-tile [card]="card" [style.--i]="$index" />
          }
        </div>
        @if (acted()) {
          <p class="sum">22 + 3 + 4 = <b>29</b></p>
        } @else {
          <button type="button" class="button tap" (click)="act()()">
            {{ i18n.t('guide.count') }}
          </button>
        }
      }
      @default {
        <div class="top">
          <div class="me"><dg-city-role-card [role]="merchant" /></div>
          <div class="city">
            @for (card of city(); track card) {
              <dg-city-tile [card]="card" />
            }
          </div>
          @for (amount of [gold()]; track amount) {
            <span class="purse"
              ><i aria-hidden="true"></i>{{ amount }}
              <span class="sr-only">{{ i18n.t('game.stad-en-kroon.scores.treasury') }}</span></span
            >
          }
        </div>
        @if (step() === 3) {
          <div class="hand">
            @for (card of hand(); track card) {
              <button
                type="button"
                [class.tap]="card === built && !acted()"
                [disabled]="card !== built || acted()"
                (click)="act()()"
              >
                <dg-city-tile [card]="card" />
              </button>
            }
          </div>
        } @else if (!acted()) {
          <button type="button" class="button tap" (click)="act()()">
            {{ i18n.t(step() === 2 ? 'guide.gold' : 'guide.income') }}
          </button>
        } @else {
          <span class="coins" aria-hidden="true">
            @for (coin of coins(); track coin) {
              <i [style.--i]="coin"></i>
            }
          </span>
        }
      }
    }
  `,
})
export class StadEnKroonScene {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);

  readonly step = input.required<GuideSceneInputs['step']>();
  readonly acted = input.required<GuideSceneInputs['acted']>();
  readonly act = input.required<GuideSceneInputs['act']>();

  protected readonly merchant = MERCHANT;
  protected readonly built = BUILT;
  protected readonly roles = ROLES;
  protected readonly full = FULL;
  protected readonly shown = linkedSignal<number, number>({
    source: this.step,
    computation: () => 1,
  });
  private readonly picked = linkedSignal({ source: this.step, computation: (step) => step === 5 });
  protected readonly effect = computed(() =>
    this.picked()
      ? `${this.roleName(this.shown())}: ${this.i18n.text(`game.stad-en-kroon.role.${this.shown()}.effect`)}`
      : '',
  );
  protected readonly gold = computed(() => GOLD[this.step()]?.[this.acted() ? 1 : 0] ?? 0);
  protected readonly coins = computed(() => (this.step() === 2 ? [0, 1, 2] : [0, 1]));
  protected readonly city = computed((): readonly Building[] =>
    this.step() > 3 || (this.step() === 3 && this.acted()) ? ['herberg', BUILT] : ['herberg'],
  );
  protected readonly hand = computed(() =>
    this.acted() ? HAND.filter((card) => card !== BUILT) : HAND,
  );

  protected roleName(role: number): string {
    return this.i18n.text(`game.stad-en-kroon.role.${role}`);
  }

  protected choose(role: number): void {
    if (this.step() === 0 && role === MERCHANT) {
      this.act()();
      return;
    }
    this.shown.set(role);
    this.picked.set(true);
    this.fx.play('card');
  }
}
