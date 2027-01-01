import { Component, computed, inject } from '@angular/core';
import { SeasonArt, SeasonWardrobe } from './season-art';

/** Genoeg stukjes slinger voor een breed scherm; wat niet past valt buiten beeld. */
const FLAGS = 36;
const DRIFTERS = 14;
/** De laatste paar zweven voor de tegels langs (niet tijdens het spelen). */
const FRONT = 4;

/** Vaste, maar willekeurig ogende plek en snelheid voor deeltje nummer `index`. */
const spread = (index: number, step: number): number => ((index * step) % 97) / 97;

/**
 * De versiering van het thema achter een pagina: een slinger onder de balk en losse dingen die door het
 * beeld zweven. Zet hem als eerste in een `.world`. Je kunt er altijd doorheen tikken, en bij "minder
 * beweging" hangt alles stil. Tijdens een spel is er geen slinger en blijft alles achter de tafel.
 */
@Component({
  selector: 'dg-season-sky',
  imports: [SeasonArt],
  host: { 'aria-hidden': 'true' },
  styleUrl: './season-sky.scss',
  template: `
    @if (wardrobe.look(); as look) {
      <div class="garland">
        @for (flag of flags(); track $index) {
          <span class="flag" [style.--i]="$index">
            <svg viewBox="0 0 64 14" focusable="false"><path d="M0 1q32 20 64 0" /></svg>
            <dg-season-art [name]="flag" />
          </span>
        }
      </div>
      @for (layer of layers(); track $index) {
        <div class="air air--{{ look.motion }}" [class.air--front]="$index === 1">
          @for (item of layer; track $index) {
            <span
              class="drift"
              [style.--x]="item.x"
              [style.--y]="item.y"
              [style.--size]="item.size"
              [style.--time]="item.time"
              [style.--wait]="item.wait"
            >
              <dg-season-art [name]="item.art" />
            </span>
          }
        </div>
      }
    }
  `,
})
export class SeasonSky {
  protected readonly wardrobe = inject(SeasonWardrobe);

  protected readonly flags = computed(() => {
    const garland = this.wardrobe.look()?.garland ?? [];
    return Array.from({ length: FLAGS }, (_, index) => garland[index % garland.length]);
  });
  /** Achter de pagina, en een paar ervoor. */
  protected readonly layers = computed(() => {
    const drift = this.wardrobe.look()?.drift ?? [];
    const all = Array.from({ length: DRIFTERS }, (_, index) => {
      const time = 13 + spread(index, 31) * 12;
      return {
        art: drift[index % drift.length],
        x: `${(spread(index, 37) * 100).toFixed(1)}%`,
        y: `${(spread(index + 3, 61) * 100).toFixed(1)}%`,
        size: `${(0.625 + spread(index, 53) * 0.875).toFixed(2)}rem`,
        time: `${time.toFixed(1)}s`,
        // Negatief: bij het openen zijn ze al onderweg.
        wait: `${(-spread(index, 71) * time).toFixed(1)}s`,
      };
    });
    return [all.slice(FRONT), all.slice(0, FRONT)];
  });
}
