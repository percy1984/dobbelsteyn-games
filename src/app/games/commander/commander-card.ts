import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CardInfo, CardState, describeCard, imageUrl, isEquipment } from './commander-view';

/** Een kaart als knop. Zonder plaatje (een fiche, of geen verbinding) staat de tekst er. */
@Component({
  imports: [NgOptimizedImage],
  selector: 'dg-commander-card',
  styleUrl: './commander-card.scss',
  template: `
    <button
      type="button"
      class="card"
      [class.card--tapped]="card().tapped"
      [class.card--sel]="card().sel"
      [class.card--act]="card().act"
      [class.card--chosen]="card().chosen || picked()"
      [class.card--attacking]="card().attacking"
      [class.card--phased]="card().phased"
      [class.card--back]="!info()"
      [attr.data-id]="card().id"
      [attr.aria-pressed]="pressable() ? !!(card().chosen || picked()) : null"
      (click)="tapped.emit(card())"
      (mouseenter)="seen.emit(card())"
      (focus)="seen.emit(card())"
    >
      <span class="sr-only">{{ label() }}</span>
      @if (info(); as info) {
        <span class="card__text" aria-hidden="true">
          <strong>{{ info.name }}</strong>
          <span>{{ info.type }}</span>
        </span>
        @if (image(); as src) {
          <img [ngSrc]="src" width="146" height="204" alt="" />
        }
      }
      @if (count() > 1) {
        <span class="badge badge--count" aria-hidden="true">{{ count() }}×</span>
      }
      @if (badge()) {
        <span class="badge badge--stats" aria-hidden="true">{{ badge() }}</span>
      }
      @if (counters()) {
        <span class="badge badge--counters" aria-hidden="true">{{ counters() }}</span>
      }
      @if (tie()) {
        <span class="badge badge--tie" [class.badge--loose]="tie() === 'loose'" aria-hidden="true">
          {{
            i18n.t(tie() === 'loose' ? 'game.commander.card.loose' : 'game.commander.card.attached')
          }}
        </span>
      }
      @if (order()) {
        <span class="badge badge--order" aria-hidden="true">{{ order() }}</span>
      }
    </button>
  `,
})
export class CommanderCard {
  protected readonly i18n = inject(I18n);

  readonly card = input.required<CardState>();
  readonly info = input.required<CardInfo | null>();
  readonly count = input(1);
  /** In een keuzevenster: deze kaart is gekozen. */
  readonly picked = input(false);
  readonly pressable = input(false);
  /** Ligt open op tafel; alleen daar telt of een uitrusting los of vast is. */
  readonly placed = input(false);
  /** Volgnummer bij het kiezen van een volgorde. */
  readonly order = input(0);
  readonly tapped = output<CardState>();
  /** De muis of de focus staat op deze kaart. */
  readonly seen = output<CardState>();

  protected readonly tie = computed(() =>
    !this.placed()
      ? null
      : this.card().on !== undefined
        ? 'attached'
        : isEquipment(this.info())
          ? 'loose'
          : null,
  );
  protected readonly label = computed(() => {
    const tie = this.tie();
    const text = [
      describeCard(this.i18n, this.card(), this.info(), this.count()),
      tie ? this.i18n.t(`game.commander.card.${tie}`) : '',
    ]
      .filter(Boolean)
      .join(', ');
    return this.card().act || this.card().sel
      ? `${text}. ${this.i18n.t('game.commander.card.usable')}`
      : text;
  });
  protected readonly image = computed(() => {
    const path = this.info()?.image;
    return path ? imageUrl(path, 'small') : null;
  });
  protected readonly badge = computed(() => {
    const { power, toughness, damage, loyalty } = this.card();
    return power !== undefined
      ? `${power}/${(toughness ?? 0) - (damage ?? 0)}`
      : loyalty !== undefined
        ? `${loyalty}`
        : '';
  });
  protected readonly counters = computed(() => {
    const { counters, loyalty } = this.card();
    const total = Object.entries(counters ?? {})
      // Loyaliteit staat er al als getal.
      .filter(([name]) => loyalty === undefined || !/loyal/i.test(name))
      .reduce((sum, [, n]) => sum + n, 0);
    return total ? `+${total}` : '';
  });
}
