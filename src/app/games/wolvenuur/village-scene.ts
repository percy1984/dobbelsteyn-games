import { Component, computed, input } from '@angular/core';
import { Avatar } from '../../shared/avatar/avatar';
import { RoleEmblem } from './role-emblem';
import { Role } from './wolvenuur.models';

/** Het licht boven het dorp. Alleen wat iedereen toch al weet: de fase en wie er won. */
export type Mood =
  'roles' | 'night' | 'dawn' | 'day' | 'vote' | 'verdict' | 'village' | 'wolves' | 'wisp';

/** Wie eruit ging, door de wolven (`night`) of door de stemming (`vote`). Dat ziet iedereen. */
export interface Fallen {
  readonly name: string;
  readonly seat: number;
  readonly bot: boolean;
  readonly by: 'night' | 'vote';
  /** Alleen als de instelling de rol laat zien. */
  readonly role: Role | null;
}

/** Het dorp in silhouet. Zon en maan schuiven met de fase mee. Alleen beeld: de melding staat eronder. */
@Component({
  selector: 'dg-village-scene',
  imports: [Avatar, RoleEmblem],
  styleUrl: './village-scene.scss',
  host: { 'aria-hidden': 'true', '[class]': "'mood mood--' + mood()" },
  template: `
    <svg class="land" viewBox="0 0 400 230" preserveAspectRatio="xMidYMax slice">
      <g class="stars">
        @for (star of stars; track $index) {
          <circle [attr.cx]="star[0]" [attr.cy]="star[1]" [attr.r]="star[2]" />
        }
      </g>
      <g class="sun">
        <circle class="halo" cx="200" cy="80" r="62" />
        <circle class="halo" cx="200" cy="80" r="44" />
        <circle class="disc" cx="200" cy="80" r="27" />
      </g>
      <g class="moon">
        <circle class="halo" cx="200" cy="80" r="62" />
        <circle class="halo" cx="200" cy="80" r="46" />
        <circle class="disc" cx="200" cy="80" r="31" />
        <path
          class="crater"
          d="M186 72a6 5 0 1 0 .1 0zM208 88a8 7 0 1 0 .1 0zM204 62a4 3 0 1 0 .1 0z"
        />
      </g>
      <path
        class="cloud"
        d="M52 66q2-14 18-13 7-12 21-5 15-3 16 10 12 1 11 10H46q-4-2 6-2zM292 44q3-10 15-8 9-9 19-1 13-1 12 8 8 2 6 7h-58q-4-4 6-6z"
      />
      <path class="far" d="M0 150q50-46 105-18 46-40 98-6 60-44 112-4 40-26 85 2v110H0z" />
      <path
        class="pines"
        d="M6 178l10-34 10 34zM22 180l12-44 12 44zM44 180l9-30 9 30zM330 180l10-36 10 36zM346 182l13-50 13 50zM370 182l11-38 11 38zM386 184l8-28 8 28z"
      />
      <g class="homes">
        <path d="M66 196v-28l20-18 20 18v28zM112 198v-36l16-14h22l14 14v36z" />
        <path d="M96 150v-12h7v18zM144 150v-16h7v18z" />
        <path d="M178 200v-54l-3-2 15-38 1.5-9h2l1.5 9 15 38-3 2v8h32l12 14v32zM190 100h6v-4h-6z" />
        <path d="M262 198v-30l17-20h26l15 20v30zM292 150v-16h7v20zM316 200v-22l15-14 15 14v22z" />
      </g>
      <g class="lights">
        <path d="M78 176h7v8h-7zM89 176h7v8h-7z" />
        <path d="M120 170h8v9h-8zM134 170h8v9h-8zM148 170h8v9h-8z" />
        <path d="M188 128q5-7 10 0v11h-10zM214 176h7v9h-7zM227 176h7v9h-7z" />
        <path d="M270 176h8v9h-8zM286 176h8v9h-8zM302 176h8v9h-8zM326 182h9v9h-9z" />
      </g>
      <path class="near" d="M0 204q60-22 130-10 70-14 140-2 70-10 130 4v40H0z" />
      <path
        class="fence"
        d="M10 196h3v22h-3zM26 192h3v24h-3zM42 190h3v24h-3zM4 200h48v3H4zM352 192h3v22h-3zM368 194h3v22h-3zM384 196h3v22h-3zM346 202h50v3h-50z"
      />
      <path class="mist" d="M-40 196q60-16 130-4t130-2 130 4 130-4v20H-40z" />
    </svg>

    @if (fallen(); as fallen) {
      <div class="fallen fallen--{{ fallen.by }}">
        <dg-avatar [name]="fallen.name" [bot]="fallen.bot" [seat]="fallen.seat" />
        <svg class="mark" viewBox="0 0 100 100">
          @if (fallen.by === 'night') {
            <path class="stroke" d="M22 8q14 40 2 86l8-10q12-38-10-76z" />
            <path class="stroke stroke--2" d="M46 4q16 44 2 92l9-10q12-44-11-82z" />
            <path class="stroke stroke--3" d="M70 8q14 40 2 86l8-10q12-38-10-76z" />
          } @else {
            <path class="stroke" d="M10 18l8-8 74 72-9 8z" />
            <path class="stroke stroke--2" d="M82 10l8 8-72 74-8-9z" />
          }
        </svg>
        @if (fallen.role; as role) {
          <dg-role-emblem class="fallen__role" [role]="role" />
        }
      </div>
    } @else if (crest(); as crest) {
      <div class="crest">
        <i class="rays"></i>
        <dg-role-emblem [role]="crest" />
      </div>
    }
  `,
})
export class VillageScene {
  readonly mood = input.required<Mood>();
  readonly fallen = input<Fallen | null>(null);

  protected readonly stars = Array.from({ length: 34 }, (_, i) => [
    (i * 97 + 13) % 400,
    (i * 53 + 7) % 118,
    i % 5 === 0 ? 1.7 : 0.9,
  ]);
  /** Het embleem van de winnaars. */
  protected readonly crest = computed<Role | null>(() => {
    switch (this.mood()) {
      case 'village':
        return 'villager';
      case 'wolves':
        return 'wolf';
      case 'wisp':
        return 'wisp';
      default:
        return null;
    }
  });
}
