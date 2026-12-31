import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { HoldPad } from './hold-pad';
import { AwakeView } from './wolvenuur.models';

/**
 * Het scherm in de nacht: voor iedereen hetzelfde donkere scherm, wakker of niet. Pas als je het vlak
 * onderin vasthoudt, zie je of je geroepen bent. Er staat geen melding voor schermlezers in, want die
 * zou een geheim hardop voorlezen.
 */
@Component({
  selector: 'dg-night-screen',
  imports: [HoldPad],
  styleUrl: './night-screen.scss',
  template: `
    <dialog
      #dialog
      class="night"
      [attr.aria-label]="i18n.t('game.wolvenuur.night.title')"
      (cancel)="$event.preventDefault()"
    >
      <div class="night__secret">
        @if (open()) {
          @if (awake(); as awake) {
            <h2>{{ i18n.text('game.wolvenuur.awake.' + awake.step) }}</h2>
            <p>{{ task() }}</p>
            @if (awake.mates.length > 0) {
              <p>
                {{ i18n.t('game.wolvenuur.mates') }}
                @for (mate of awake.mates; track mate.seat) {
                  <strong class="night__mate"
                    >{{ name(mate.seat)
                    }}{{ mate.pick === null ? '' : ' → ' + name(mate.pick) }}</strong
                  >
                }
              </p>
            }
            @if (awake.learned.length > 0) {
              <ul class="night__learned">
                @for (item of awake.learned; track item.seat) {
                  <li>
                    {{ name(item.seat) }}:
                    <strong>{{
                      i18n.text('game.wolvenuur.learned.' + awake.step + '.' + item.value)
                    }}</strong>
                  </li>
                }
              </ul>
            }
            <div class="night__targets">
              @for (seat of awake.targets; track seat) {
                <button
                  type="button"
                  class="target"
                  [attr.data-target]="seat"
                  [class.target--hover]="hover() === seat"
                  [class.target--picked]="awake.pick === seat"
                  [attr.aria-pressed]="awake.pick === seat"
                  (click)="pick.emit(seat)"
                >
                  {{ name(seat) }}
                </button>
              }
            </div>
          } @else {
            <h2>{{ i18n.t('game.wolvenuur.asleep') }}</h2>
            <p>{{ i18n.t('game.wolvenuur.asleep.hint') }}</p>
          }
        } @else {
          <svg class="night__moon" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M30 6a18 18 0 1012 26A15 15 0 0130 6z" fill="#3a4568" />
          </svg>
        }
      </div>
      @if (needsSound()) {
        <button type="button" class="night__sound" (click)="unlock.emit()">
          {{ i18n.t('game.wolvenuur.sound.on') }}
        </button>
      }
      <dg-hold-pad [(open)]="open" (hover)="hover.set($event)" (picked)="pick.emit($event)" />
    </dialog>
  `,
})
export class NightScreen {
  protected readonly i18n = inject(I18n);

  readonly awake = input.required<AwakeView | null>();
  readonly names = input.required<ReadonlyMap<number, string>>();
  /** Alleen op de telefoon met de stem, als de browser het geluid nog tegenhoudt. */
  readonly needsSound = input(false);
  readonly pick = output<number>();
  readonly unlock = output<void>();

  protected readonly open = signal(false);
  protected readonly hover = signal<number | null>(null);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly task = computed(() => {
    const awake = this.awake();
    if (!awake) {
      return '';
    }
    if (awake.targets.length === 0) {
      return awake.step === 'wolves'
        ? this.i18n.t(
            awake.mates.length > 0 ? 'game.wolvenuur.task.meet' : 'game.wolvenuur.task.alone',
          )
        : this.i18n.t('game.wolvenuur.task.done');
    }
    return this.i18n.text('game.wolvenuur.task.' + awake.step);
  });

  constructor() {
    // Als venster boven alles: de rest van de pagina is dan ook met het toetsenbord niet te bereiken.
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    });
  }

  protected name(seat: number): string {
    return this.names().get(seat) ?? '';
  }
}
