import { Component, computed, input } from '@angular/core';
import { ArtName, GardenArt } from './garden-art';
import { Weather } from './garden';
import { GoalPicture } from './goal-picture';

/** Iets wat groot in beeld komt: het weer, een gehaalde opdracht of iets wat iemand pakt. */
export interface Moment {
  /** Oplopend, zodat hetzelfde moment opnieuw begint. */
  readonly key: number;
  readonly kind: 'weather' | 'goal' | 'gain';
  readonly art: ArtName;
  readonly goal?: string;
  readonly points?: number;
}

/** Het weer boven de tuin, en wat er nu groot gebeurt. Alleen beeld: de melding vertelt het in woorden. */
@Component({
  selector: 'dg-garden-sky',
  imports: [GardenArt, GoalPicture],
  styleUrl: './garden-sky.scss',
  host: { 'aria-hidden': 'true' },
  template: `
    @if (weather(); as weather) {
      <div class="sky sky--{{ weather }}" [class.sky--calm]="calm()"><i></i><i></i></div>
    }
    @for (now of shown(); track now.key) {
      <div class="moment moment--{{ now.kind }}">
        <i class="rays"></i>
        @if (now.goal) {
          <div class="prize">
            <dg-goal-picture [goal]="now.goal" />
            <span class="prize__points">+{{ now.points }}</span>
          </div>
        } @else {
          <dg-garden-art [name]="now.art" />
        }
      </div>
    }
  `,
})
export class GardenSky {
  readonly weather = input<Weather | null>(null);
  /** Het weer op de achtergrond, omdat jij aan zet bent. */
  readonly calm = input(false);
  readonly moment = input<Moment | null>(null);
  protected readonly shown = computed(() => {
    const moment = this.moment();
    return moment ? [moment] : [];
  });
}
