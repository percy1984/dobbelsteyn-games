import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import type { MechanicId } from '../engine';
import { isImplemented } from '../engine/mechanics';
import { CATEGORIES, MECHANICS, type MechanicInfo } from '../engine/mechanics/registry';
import { GameTexts } from '../i18n/game-texts';
import type { GameSettings, PresetId } from '../settings/settings';
import { PRESET_IDS } from '../settings/validate';
import { mechanicImage, type ThemeManifest } from '../themes/themes';

interface Row {
  readonly info: MechanicInfo;
  readonly on: boolean;
  readonly image: string | null;
  /** Waarom de schakelaar vastzit (of null). */
  readonly lockedBecause: string | null;
}

/**
 * Spelelementen kiezen: eerst een preset, daarna per categorie een grote schakelaar per element.
 * Goud zit vast, verliesmechanieken zijn grijs in Ontspannen, en een element zonder zijn vereiste
 * element (oliebron zonder olie) is grijs met uitleg.
 */
@Component({
  selector: 'dg-dor-mechanics-panel',
  imports: [NgOptimizedImage],
  template: `
    <p class="panel__intro">{{ texts.t('groep.elementenUitleg') }}</p>
    <fieldset>
      <legend>{{ texts.t('preset.label') }}</legend>
      <div class="presets">
        @for (p of presets; track p) {
          <label class="preset">
            <input
              type="radio"
              name="dor-preset"
              [value]="p"
              [checked]="settings().preset === p"
              [disabled]="p === 'eigen'"
              (change)="presetChosen.emit(p)"
            />
            <span>{{ texts.text('preset.' + p) }}</span>
          </label>
        }
      </div>
    </fieldset>
    @for (group of groups(); track group.category) {
      <fieldset>
        <legend>{{ texts.text('cat.' + group.category) }}</legend>
        <ul class="panel__list">
          @for (row of group.rows; track row.info.id) {
            <li class="row" [class.row--off]="!!row.lockedBecause && !row.info.alwaysOn">
              @if (row.image; as img) {
                <img class="row__img" [ngSrc]="img" width="100" height="100" alt="" />
              } @else {
                <span
                  class="row__img"
                  [class]="'row__img--' + row.info.id"
                  aria-hidden="true"
                ></span>
              }
              <span class="row__text">
                <strong [id]="'dor-mech-' + row.info.id">{{
                  texts.mechanicName(row.info.id)
                }}</strong>
                <span class="row__explain" [id]="'dor-mech-uitleg-' + row.info.id">
                  {{ texts.mechanicExplanation(row.info.id) }}
                  @if (row.info.isVerliesmechaniek) {
                    <span class="row__badge">{{ texts.t('element.verlies') }}</span>
                  }
                  @if (row.lockedBecause) {
                    <span class="row__note">{{ row.lockedBecause }}</span>
                  }
                </span>
              </span>
              <button
                type="button"
                role="switch"
                class="switch"
                [attr.aria-checked]="row.on"
                [attr.aria-labelledby]="'dor-mech-' + row.info.id"
                [attr.aria-describedby]="'dor-mech-uitleg-' + row.info.id"
                [disabled]="!!row.lockedBecause"
                (click)="toggled.emit({ id: row.info.id, on: !row.on })"
              >
                <span class="switch__knob" aria-hidden="true"></span>
                <span class="switch__text" aria-hidden="true">{{
                  row.on ? texts.t('schakelaar.aan') : texts.t('schakelaar.uit')
                }}</span>
              </button>
            </li>
          }
        </ul>
      </fieldset>
    }
  `,
  styleUrl: './mechanics-panel.scss',
})
export class MechanicsPanel {
  protected readonly texts = inject(GameTexts);
  readonly settings = input.required<GameSettings>();
  readonly theme = input.required<ThemeManifest>();
  readonly presetChosen = output<PresetId>();
  readonly toggled = output<{ id: MechanicId; on: boolean }>();

  protected readonly presets = PRESET_IDS;

  protected readonly groups = computed(() => {
    const settings = this.settings();
    const theme = this.theme();
    return CATEGORIES.map((category) => ({
      category,
      rows: MECHANICS.filter((info) => info.category === category).map((info): Row => ({
        info,
        on: settings.mechanics[info.id],
        image: mechanicImage(theme, info.id),
        lockedBecause: this.lockReason(info, settings),
      })),
    }));
  });

  private lockReason(info: MechanicInfo, settings: GameSettings): string | null {
    if (info.alwaysOn) {
      return this.texts.t('element.altijd');
    }
    if (!isImplemented(info.id)) {
      return this.texts.t('element.binnenkort');
    }
    const missing = info.vereist.find((dep) => !settings.mechanics[dep]);
    if (missing) {
      return this.texts.t('element.vereist', { naam: this.texts.mechanicName(missing) });
    }
    if (info.isVerliesmechaniek && settings.mode === 'ontspannen') {
      return this.texts.t('element.ontspannen');
    }
    return null;
  }
}
