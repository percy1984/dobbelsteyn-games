import { Component, input } from '@angular/core';
import { Role } from './wolvenuur.models';

/** Een eigen, eenvoudige tekening per rol. Versiering: de naam van de rol staat er altijd bij. */
@Component({
  selector: 'dg-role-emblem',
  styles: `
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
    }
  `,
  template: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#1b2440" stroke="#8fa3d9" stroke-width="1.5" />
      @switch (role()) {
        @case ('wolf') {
          <path d="M11 9l8 7h10l8-7 1 15-14 16L10 24z" fill="#a9b4cc" />
          <path d="M17 24l5 2-4 2zM31 24l-5 2 4 2z" fill="#ffcf5a" />
          <path d="M21 33h6l-3 4z" fill="#1b2440" />
        }
        @case ('shadow') {
          <path d="M11 9l8 7h10l8-7 1 15-14 16L10 24z" fill="#0b0f1e" stroke="#7d6bb8" />
          <path d="M17 25h5M26 25h5" stroke="#c6b5ff" stroke-width="2" stroke-linecap="round" />
        }
        @case ('villager') {
          <path d="M10 24L24 12l14 12v14H10z" fill="#c98f5a" />
          <path d="M20 38V28h8v10z" fill="#ffdf8f" />
        }
        @case ('stargazer') {
          <path d="M24 8l4 11 11 4-11 4-4 12-4-12-11-4 11-4z" fill="#ffe08a" />
          <circle cx="37" cy="12" r="2" fill="#fff" />
          <circle cx="11" cy="36" r="1.5" fill="#fff" />
        }
        @case ('herbalist') {
          <path d="M24 40V18" stroke="#8fd694" stroke-width="2.5" />
          <path
            d="M24 20c0-8 6-11 11-11 0 8-5 12-11 11zM24 30c0-8-6-11-11-11 0 8 5 12 11 11z"
            fill="#5fb872"
          />
        }
        @case ('bellringer') {
          <path d="M13 33c4-3 3-19 11-20 8 1 7 17 11 20z" fill="#e0b04a" />
          <circle cx="24" cy="36" r="3" fill="#fff0c2" />
          <circle cx="24" cy="11" r="2.5" fill="none" stroke="#e0b04a" stroke-width="2" />
        }
        @case ('tracker') {
          <ellipse cx="18" cy="29" rx="4" ry="7" fill="#d9b18a" transform="rotate(-12 18 29)" />
          <ellipse cx="31" cy="19" rx="4" ry="7" fill="#d9b18a" transform="rotate(12 31 19)" />
        }
        @case ('wisp') {
          <path
            d="M24 8c9 10 11 15 11 20a11 11 0 01-22 0c0-4 4-6 5-11 3 2 4 4 4 6 3-4 3-9 2-15z"
            fill="#7be0d6"
          />
          <circle cx="24" cy="30" r="5" fill="#effffd" />
        }
      }
    </svg>
  `,
})
export class RoleEmblem {
  readonly role = input.required<Role>();
}
