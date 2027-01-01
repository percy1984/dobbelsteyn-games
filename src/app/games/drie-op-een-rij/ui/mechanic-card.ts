import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import type { MechanicId } from '../engine';
import { GameTexts } from '../i18n/game-texts';
import { mechanicImage, type ThemeManifest } from '../themes/themes';

/** Uitlegkaart van één spelelement: plaatje, naam en één of twee zinnen. */
@Component({
  selector: 'dg-dor-mechanic-card',
  imports: [NgOptimizedImage],
  template: `
    <div class="mech">
      @if (image(); as img) {
        <img class="mech__img" [ngSrc]="img" width="100" height="100" alt="" />
      } @else {
        <span class="mech__img mech__img--gold" aria-hidden="true"></span>
      }
      <div>
        @if (showName()) {
          <h3 class="mech__name">{{ texts.mechanicName(mechanic()) }}</h3>
        }
        <p class="mech__text">{{ texts.mechanicExplanation(mechanic()) }}</p>
      </div>
    </div>
  `,
  styles: `
    .mech {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .mech__img {
      flex: none;
      width: 4.5rem;
      height: 4.5rem;
      border-radius: 1.125rem;
      background: #33206f;
      box-shadow: inset 0 0.1875rem 0.375rem rgb(0 0 0 / 0.4);
      padding: 0.25rem;
    }
    .mech__img--gold {
      background: repeating-linear-gradient(45deg, #f2b91f 0 0.4rem, #ffe27a 0.4rem 0.8rem);
      box-shadow: inset 0 0 0 3px #a86a00;
    }
    .mech__name {
      margin: 0 0 0.25rem;
      font-size: 1.25rem;
      font-weight: 400;
    }
    .mech__text {
      margin: 0;
      font-size: 1.125rem;
    }
  `,
})
export class MechanicCard {
  protected readonly texts = inject(GameTexts);
  readonly mechanic = input.required<MechanicId>();
  readonly theme = input.required<ThemeManifest>();
  readonly showName = input(true);

  protected readonly image = computed(() => {
    const id = this.mechanic();
    if (id === 'goud' || id === 'zilver') {
      return null;
    }
    return mechanicImage(this.theme(), id, id === 'verborgenSchat' ? 1 : 0);
  });
}
