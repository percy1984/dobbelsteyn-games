import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Fx } from '../../../core/fx/fx';
import { I18n } from '../../../core/i18n/i18n';
import { CourtCardFace } from '../../../games/hofpost/court-card';
import { CourtCard, cardsOf } from '../../../games/hofpost/court-cards';
import { Avatar } from '../../../shared/avatar/avatar';
import { GuideSceneInputs } from '../guide.models';

/** Jouw hand per stap, voor en na de zet. */
const HANDS: readonly (readonly [readonly CourtCard[], readonly CourtCard[]])[] = [
  [['priest'], ['priest']],
  [['priest'], ['priest', 'guard']],
  [['priest', 'guard'], ['priest']],
  [['priest', 'handmaid'], ['priest']],
  [['countess'], ['countess']],
];
/** De kaart die je in een stap moet spelen. */
const PLAY: Readonly<Record<number, CourtCard>> = { 2: 'guard', 3: 'handmaid' };
const GUESSES: readonly CourtCard[] = ['baron', 'prince', 'king'];

/** Oefenen met Hofpost: een tafel met twee tegenstanders, en aan het eind het hele hof. */
@Component({
  selector: 'dg-hofpost-scene',
  imports: [Avatar, CourtCardFace],
  styleUrl: './hofpost-scene.scss',
  template: `
    @if (step() === 5) {
      <div class="court">
        <div class="court__big">
          <dg-court-card [card]="shown()" edition="16-cards" [effect]="true" />
        </div>
        <div class="court__all">
          @for (info of court; track info.id) {
            <button type="button" [attr.aria-pressed]="shown() === info.id" (click)="show(info.id)">
              <dg-court-card [card]="info.id" edition="16-cards" />
            </button>
          }
        </div>
      </div>
    } @else {
      <div class="others">
        @for (other of others(); track other.name) {
          <button
            type="button"
            class="other"
            [class.other--out]="other.out"
            [class.tap]="other.target"
            [disabled]="!other.target"
            (click)="aim(other.name)"
          >
            <dg-avatar [name]="other.name" />
            <span>{{ other.name }}</span>
            <span class="small">
              @if (other.card; as card) {
                <dg-court-card [card]="card" edition="16-cards" />
              } @else {
                <i class="back"></i>
              }
            </span>
          </button>
        }
      </div>

      <div class="middle">
        @if (phase() === 'guess') {
          @for (guess of guesses; track guess) {
            <button
              type="button"
              class="button button--small"
              [class.button--secondary]="wrong().includes(guess)"
              [disabled]="wrong().includes(guess)"
              (click)="guessed(guess)"
            >
              {{ name(guess) }}
            </button>
          }
        } @else if (step() === 1) {
          <button
            type="button"
            class="deck"
            [class.tap]="!acted()"
            [disabled]="acted()"
            [attr.aria-label]="i18n.t('guide.draw')"
            (click)="act()()"
          >
            <i class="back"></i>
          </button>
        } @else if (played(); as card) {
          <span class="small small--played"
            ><dg-court-card [card]="card" edition="16-cards"
          /></span>
          @if (step() === 3) {
            <b class="stamp">{{ i18n.t('game.hofpost.safe') }}</b>
          }
        } @else if (step() === 4 && acted()) {
          <b class="seal" aria-hidden="true">+1</b>
        }
      </div>

      <div class="hand">
        @for (card of hand(); track card) {
          <button
            type="button"
            class="hand__card"
            [class.tap]="canPlay(card)"
            [class.chosen]="phase() !== 'play' && card === playable()"
            [disabled]="!canPlay(card)"
            (click)="play(card)"
          >
            <dg-court-card [card]="card" edition="16-cards" />
          </button>
        }
      </div>
    }
  `,
})
export class HofpostScene {
  protected readonly i18n = inject(I18n);
  private readonly fx = inject(Fx);

  readonly step = input.required<GuideSceneInputs['step']>();
  readonly acted = input.required<GuideSceneInputs['acted']>();
  readonly act = input.required<GuideSceneInputs['act']>();

  protected readonly court = cardsOf('16-cards');
  protected readonly guesses = GUESSES;
  protected readonly shown = linkedSignal<number, CourtCard>({
    source: this.step,
    computation: () => 'princess',
  });
  /** De Wachter speel je in drieën: de kaart, een speler en dan je gok. */
  protected readonly phase = linkedSignal<unknown, 'play' | 'target' | 'guess' | 'done'>({
    source: () => `${this.step()} ${this.acted()}`,
    computation: () => (this.acted() ? 'done' : 'play'),
  });
  protected readonly wrong = linkedSignal<number, readonly CourtCard[]>({
    source: this.step,
    computation: () => [],
  });
  protected readonly playable = computed(() => PLAY[this.step()]);
  protected readonly hand = computed(() => HANDS[this.step()]?.[this.acted() ? 1 : 0] ?? []);
  protected readonly played = computed(() => (this.acted() ? this.playable() : undefined));
  protected readonly others = computed(() => {
    const step = this.step();
    const acted = this.acted();
    const bramOut = step > 2 || (step === 2 && acted);
    const aiming = this.phase() === 'target';
    return [
      {
        name: 'Saar',
        out: false,
        target: step === 4 && !acted,
        card: step === 4 && acted ? ('baron' as const) : null,
      },
      { name: 'Bram', out: bramOut, target: aiming, card: bramOut ? ('prince' as const) : null },
    ];
  });

  protected name(card: CourtCard): string {
    return this.i18n.t(`game.hofpost.card.${card}`);
  }

  protected canPlay(card: CourtCard): boolean {
    return this.phase() === 'play' && card === this.playable();
  }

  protected play(card: CourtCard): void {
    if (card === 'guard') {
      this.phase.set('target');
      this.fx.play('card');
    } else {
      this.act()();
    }
  }

  protected aim(name: string): void {
    if (name === 'Bram') {
      this.phase.set('guess');
      this.fx.play('tap');
    } else {
      this.act()();
    }
  }

  protected guessed(card: CourtCard): void {
    if (card === 'prince') {
      this.act()();
    } else {
      this.wrong.update((wrong) => [...wrong, card]);
      this.fx.play('bad');
    }
  }

  protected show(card: CourtCard): void {
    this.shown.set(card);
    this.fx.play('card');
  }
}
