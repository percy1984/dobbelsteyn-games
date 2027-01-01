import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Avatar } from '../../shared/avatar/avatar';
import { AwakeView } from './wolvenuur.models';

/**
 * Het scherm in de nacht. Wie slaapt ziet een donker scherm, voor iedereen hetzelfde. Word je geroepen, dan
 * staat er vanzelf wat je kunt doen, en je tikt gewoon een naam aan; is je beurt voorbij, dan is het weer
 * donker. De anderen hebben dan hun ogen dicht. Er staat geen melding voor schermlezers in, want die zou
 * een geheim hardop voorlezen. Om dezelfde reden staat het klikgeluid van het platform hier uit
 * (`data-fx="off"`): een tik of trilling zou verraden dat jij wakker bent.
 */
@Component({
  selector: 'dg-night-screen',
  imports: [Avatar],
  styleUrl: './night-screen.scss',
  template: `
    <dialog
      #dialog
      class="night"
      data-fx="off"
      [attr.aria-label]="i18n.t('game.wolvenuur.night.title')"
      (cancel)="$event.preventDefault()"
    >
      <div class="night__secret">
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
                <li [class.night__answer]="item.seat === awake.pick">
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
                [class.target--picked]="awake.pick === seat"
                [attr.aria-pressed]="awake.pick === seat"
                (click)="pick.emit(seat)"
              >
                <dg-avatar [name]="name(seat)" [bot]="bots().has(seat)" [seat]="seat" />
                {{ name(seat) }}
              </button>
            }
          </div>
        } @else {
          <svg class="night__sky" viewBox="0 0 240 200" aria-hidden="true">
            <g fill="#27304f">
              <circle cx="30" cy="36" r="1.5" />
              <circle cx="62" cy="14" r="1" />
              <circle cx="84" cy="52" r="1.2" />
              <circle cx="170" cy="20" r="1.5" />
              <circle cx="206" cy="48" r="1" />
              <circle cx="222" cy="16" r="1.2" />
              <circle cx="188" cy="76" r="1" />
              <circle cx="20" cy="82" r="1" />
            </g>
            <path d="M130 22a38 38 0 1 0 26 56A32 32 0 0 1 130 22z" fill="#3a4568" />
            <path
              fill="#10162b"
              d="M0 200v-30l12-34 12 34 10-26 10 26h10v-16l18-16 18 16v16h8v-44l9-26 9 26v20h20l12 14v10h8v-18l16-14 16 14v18h8l12-36 12 36 10-28 10 28v30z"
            />
          </svg>
          <p class="night__hint">{{ i18n.t('game.wolvenuur.asleep.hint') }}</p>
        }
      </div>
      @if (needsSound()) {
        <button type="button" class="night__sound" (click)="unlock.emit()">
          {{ i18n.t('game.wolvenuur.sound.on') }}
        </button>
      }
    </dialog>
  `,
})
export class NightScreen {
  protected readonly i18n = inject(I18n);

  readonly awake = input.required<AwakeView | null>();
  readonly names = input.required<ReadonlyMap<number, string>>();
  readonly bots = input<ReadonlySet<number>>(new Set());
  /** Alleen op de telefoon met de stem, als de browser het geluid nog tegenhoudt. */
  readonly needsSound = input(false);
  readonly pick = output<number>();
  readonly unlock = output<void>();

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
    return awake.pick === null
      ? this.i18n.text('game.wolvenuur.task.' + awake.step)
      : this.i18n.t('game.wolvenuur.task.picked', { name: this.name(awake.pick) });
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
