import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { GameState, GoalKind } from '../engine';
import { HAMMER, TICKS_PER_SECOND, TIMING } from '../engine/config';
import { GameTexts } from '../i18n/game-texts';
import type { GameTextKey } from '../i18n/nl';
import { formatBoardNumber } from '../rng/rng';
import { hammerImage, mechanicImage, type ThemeManifest } from '../themes/themes';

interface GoalView {
  readonly kind: GoalKind;
  readonly text: string;
  /** Korte vorm voor Groot scherm: "3" (goud over) of "2/5". */
  readonly short: string;
  readonly img: string | null;
  readonly done: boolean;
}

const GOAL_MECH = {
  goud: null,
  amulet: 'amulet',
  schat: 'verborgenSchat',
  reiziger: 'reiziger',
  grootBlok: 'grootBlok',
  klimmer: 'klimmer',
} as const;

/**
 * De balk boven het bord (level, score, beurten of tijd, doelen) en het dashboard eronder (hamer,
 * hint, terugnemen, groot scherm en pauze), bij de duim. Met `compact` (Groot scherm) vervallen het
 * level en het bordnummer, zodat het bord zo groot mogelijk wordt. De twee delen zijn losse vakken in
 * het raster van de spelpagina.
 */
@Component({
  selector: 'dg-dor-hud',
  imports: [NgOptimizedImage],
  template: `
    <section class="top" [class.top--compact]="compact()" [attr.aria-label]="texts.t('hud.doelen')">
      <div class="top__row">
        @if (!compact()) {
          <button type="button" class="level" (click)="copy()">
            <strong class="level__name">{{ texts.t('hud.level', { n: level() }) }}</strong>
            <span class="level__board">
              @if (copied()) {
                {{ texts.t('hud.gekopieerd') }}
              } @else {
                <span class="level__number">{{
                  texts.t('hud.bord', { nummer: boardNumber() })
                }}</span>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M5.5 5.5V2.5h8v8h-3M2.5 5.5h8v8h-8z" />
                </svg>
                <span class="visually-hidden">{{ texts.t('hud.kopieer') }}</span>
              }
            </span>
          </button>
        }
        <p class="stat stat--score">
          <span class="visually-hidden">{{ texts.t('hud.punten', { n: state().score }) }}</span>
          <span class="stat__label" aria-hidden="true">{{ texts.t('hud.puntenKort') }}</span>
          @for (score of [state().score]; track score) {
            <span class="stat__value" aria-hidden="true">{{ score }}</span>
          }
        </p>
        @if (state().movesLeft !== null) {
          <p class="stat stat--moves" [class.stat--warn]="(state().movesLeft ?? 0) <= 5">
            <span class="visually-hidden">{{
              texts.t('hud.beurten', { n: state().movesLeft ?? 0 })
            }}</span>
            <span class="stat__label" aria-hidden="true">{{ texts.t('hud.beurtenKort') }}</span>
            @for (moves of [state().movesLeft]; track moves) {
              <span class="stat__value" aria-hidden="true">{{ moves }}</span>
            }
          </p>
        }
        @if (time(); as t) {
          <p class="stat stat--moves" [class.stat--warn]="t.warn">
            <span class="visually-hidden">{{ texts.t('hud.tijd', { t: t.text }) }}</span>
            <span class="stat__label" aria-hidden="true">{{ texts.t('hud.tijdKort') }}</span>
            <span class="stat__value" aria-hidden="true">{{ t.text }}</span>
          </p>
        }
      </div>
      <ul class="goals">
        @for (goal of goals(); track goal.kind) {
          <li class="goal" [class.goal--done]="goal.done" [attr.data-goal]="goal.kind">
            @if (goal.img) {
              <img class="goal__icon" [ngSrc]="goal.img" width="100" height="100" alt="" />
            } @else {
              <span class="goal__icon goal__icon--gold" aria-hidden="true"></span>
            }
            <span class="visually-hidden">{{ goal.text }}</span>
            @if (goal.done) {
              <svg class="goal__check" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            } @else {
              @for (short of [goal.short]; track short) {
                <span class="goal__count" aria-hidden="true">{{ short }}</span>
              }
            }
          </li>
        }
      </ul>
    </section>

    <div class="dock">
      <p class="dock__note" [class.dock__note--hammer]="hammerMode()">
        @if (hammerMode()) {
          {{
            hammerLevel() === 3
              ? texts.t('hamer.kiesSteen')
              : texts.t('hamer.kies', { n: hammerLevel() })
          }}
        } @else {
          <span class="dock__busy" [class.dock__busy--on]="busy()" aria-hidden="true">{{
            texts.t('hud.bezig')
          }}</span>
        }
      </p>
      <div class="dock__row">
        <button
          type="button"
          class="tool tool--hint"
          (click)="hintRequested.emit()"
          [disabled]="busy()"
        >
          <span class="tool__face" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path
                d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.900c.4.3.7.8.7 1.3h5.600c0-.5.3-1 .7-1.3A6 6 0 0 0 12 3.5z"
              />
            </svg>
          </span>
          {{ texts.t('hud.hint') }}
        </button>
        @if (canUndo()) {
          <button
            type="button"
            class="tool tool--undo"
            [attr.aria-label]="texts.t('terug.knop')"
            (click)="undoRequested.emit()"
          >
            <span class="tool__face" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M8.5 5 4.5 9l4 4M5 9h8.5a5 5 0 0 1 0 10H8" /></svg>
            </span>
            {{ texts.t('terug.ja') }}
          </button>
        }
        <div
          class="hammer"
          [class.hammer--ready]="hammerUsable()"
          [class.hammer--on]="hammerMode()"
        >
          <span class="visually-hidden">{{
            hammerLevel() > 0
              ? texts.t('hamer.niveau', { n: hammerLevel() })
              : texts.t('hamer.laden')
          }}</span>
          <progress
            class="visually-hidden"
            [attr.aria-label]="texts.t('hamer.knop')"
            [value]="hammerFill()"
            max="100"
          ></progress>
          <button
            type="button"
            class="hammer__button"
            [style.--fill]="hammerFill() + '%'"
            [disabled]="!hammerMode() && !hammerUsable()"
            (click)="hammerRequested.emit()"
          >
            <span class="hammer__face" aria-hidden="true">
              @if (hammerMode()) {
                <svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
              } @else {
                <img [ngSrc]="hammerImg()" width="100" height="100" alt="" />
              }
            </span>
            {{ hammerMode() ? texts.t('hamer.annuleren') : texts.t('hamer.knop') }}
          </button>
          @if (hammerLevel() > 0 && !hammerMode()) {
            <span class="hammer__level" aria-hidden="true">{{ hammerLevel() }}</span>
          }
        </div>
        <button type="button" class="tool tool--size" (click)="sizeToggled.emit()">
          <span class="tool__face" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              @if (compact()) {
                <path d="M9.5 4.5v5h-5M14.5 4.5v5h5M9.5 19.5v-5h-5M14.5 19.5v-5h5" />
              } @else {
                <path d="M4.5 9.5v-5h5M19.5 9.5v-5h-5M4.5 14.5v5h5M19.5 14.5v5h-5" />
              }
            </svg>
          </span>
          {{ compact() ? texts.t('scherm.klein') : texts.t('scherm.groot') }}
        </button>
        <button type="button" class="tool tool--pause" (click)="pauseRequested.emit()">
          <span class="tool__face" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M8.5 5.5v13M15.5 5.5v13" /></svg>
          </span>
          {{ texts.t('hud.pauze') }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './hud.scss',
})
export class Hud {
  protected readonly texts = inject(GameTexts);

  readonly state = input.required<GameState>();
  readonly theme = input.required<ThemeManifest>();
  readonly seed = input.required<string>();
  readonly level = input.required<number>();
  readonly busy = input(false);
  readonly hammerLevel = input(0);
  readonly hammerUsable = input(false);
  readonly hammerMode = input(false);
  readonly canUndo = input(false);
  /** Groot scherm: een smalle balk in plaats van de volledige HUD. */
  readonly compact = input(false);
  /** Wisselen tussen groot en klein scherm. */
  readonly sizeToggled = output<void>();
  readonly hammerRequested = output<void>();
  readonly undoRequested = output<void>();

  protected readonly hammerImg = computed(() => hammerImage(this.theme()));
  /** Vulling naar het volgende niveau, in procenten (vol bij het hoogste niveau). */
  protected readonly hammerFill = computed(() => {
    const value = this.state().hammer;
    if (value >= HAMMER.perLevel * HAMMER.maxLevel) return 100;
    return Math.round(((value % HAMMER.perLevel) / HAMMER.perLevel) * 100);
  });
  readonly hintRequested = output<void>();
  readonly pauseRequested = output<void>();

  protected readonly copied = signal(false);
  protected readonly boardNumber = computed(() => formatBoardNumber(this.seed()));

  protected readonly time = computed(() => {
    const ticks = this.state().ticksLeft;
    if (ticks === null) {
      return null;
    }
    const seconds = Math.ceil(ticks / TICKS_PER_SECOND);
    const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    return { text, warn: seconds <= TIMING.warnSeconds };
  });

  protected readonly goals = computed<GoalView[]>(() =>
    this.state().goals.map((goal) => {
      const mech = GOAL_MECH[goal.kind];
      const text =
        goal.kind === 'goud'
          ? this.texts.t('doel.goud', { n: goal.target - goal.done })
          : this.texts.t(`doel.${goal.kind}` as GameTextKey, {
              done: goal.done,
              target: goal.target,
            });
      return {
        kind: goal.kind,
        text,
        short:
          goal.kind === 'goud' ? String(goal.target - goal.done) : `${goal.done}/${goal.target}`,
        img: mech ? mechanicImage(this.theme(), mech, goal.kind === 'schat' ? 1 : 0) : null,
        done: goal.done >= goal.target,
      };
    }),
  );

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.boardNumber());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Klembord niet beschikbaar: het nummer staat zichtbaar in beeld.
    }
  }
}
