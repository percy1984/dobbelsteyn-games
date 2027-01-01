import { Component, computed, input } from '@angular/core';
import { CourtCard } from './court-cards';

/** De kleur van elke rol: achter het portret en op de kleine kaartjes (wit erop is goed leesbaar). */
export const COURT_TONES: Readonly<Record<CourtCard, string>> = {
  spy: '#34435f',
  guard: '#a8402a',
  priest: '#5d4a9c',
  baron: '#236148',
  handmaid: '#a24667',
  prince: '#1f6a9c',
  chancellor: '#7a5518',
  king: '#a0212f',
  countess: '#6d2a78',
  princess: '#bb2f62',
};

const SKINS: Readonly<Record<CourtCard, string>> = {
  spy: '#e0a985',
  guard: '#f0bd97',
  priest: '#f3c9a5',
  baron: '#d69a72',
  handmaid: '#8d5a3c',
  prince: '#f6cda9',
  chancellor: '#f1c5a2',
  king: '#efb994',
  countess: '#f7d6bd',
  princess: '#fbd9bd',
};

/** Het portret van een rol aan het hof, getekend in vormen: geen bestanden nodig en overal scherp. */
@Component({
  selector: 'dg-court-art',
  host: { 'aria-hidden': 'true', '[style.background-color]': 'tone()' },
  styles: `
    :host {
      display: block;
      overflow: hidden;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
    }
  `,
  template: `
    <svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMin slice" focusable="false">
      <!-- Licht achter het hoofd. -->
      <g fill="#fff" opacity="0.1">
        <path
          d="M60 62L-10 30V6zM60 62L10-20h24zM60 62L50-20h20zM60 62L86-20h24zM60 62L130 6v24zM60 62l70-8v26zM60 62l-70-8v26z"
        />
        <circle cx="60" cy="58" r="42" />
      </g>

      <!-- Wat achter het hoofd hangt. -->
      @switch (card()) {
        @case ('spy') {
          <circle cx="98" cy="22" r="12" fill="#f6e7a8" />
          <circle cx="103" cy="18" r="11" fill="#34435f" />
          <path d="M60 12C32 12 26 44 28 92h64c2-48-4-80-32-80z" fill="#161d2e" />
        }
        @case ('guard') {
          <path d="M100 20v100" stroke="#6b431f" stroke-width="5" />
          <path d="M100 2l6 20h-12zM102 24c16-4 20 8 14 20-4-6-8-8-14-8z" fill="#dfe6ee" />
        }
        @case ('handmaid') {
          <circle cx="60" cy="48" r="31" fill="#2a1710" />
        }
        @case ('prince') {
          <path d="M36 42c-4 20 0 34 6 40h36c6-6 10-20 6-40z" fill="#c98a2b" />
        }
        @case ('chancellor') {
          <g fill="#f4f1ea">
            <circle cx="36" cy="50" r="12" />
            <circle cx="84" cy="50" r="12" />
            <circle cx="34" cy="68" r="12" />
            <circle cx="86" cy="68" r="12" />
            <circle cx="37" cy="85" r="11" />
            <circle cx="83" cy="85" r="11" />
          </g>
        }
        @case ('king') {
          <path d="M36 44c-4 18-2 34 4 42h40c6-8 8-24 4-42z" fill="#8d8f96" />
        }
        @case ('countess') {
          <path
            d="M60 6C38 6 32 26 36 44c-6 14-2 28 4 34h40c6-6 10-20 4-34 4-18-2-38-24-38z"
            fill="#2b1420"
          />
          <path
            d="M44 20q16-9 32 0M41 31q19-9 38 0"
            stroke="#5a2c45"
            stroke-width="3"
            fill="none"
          />
        }
        @case ('princess') {
          <path
            d="M60 20C34 20 30 46 32 66c1 20-8 30-10 46h76c-2-16-11-26-10-46 2-20-2-46-28-46z"
            fill="#f0b53a"
          />
          <path
            d="M34 72c0 16-6 24-8 38M86 72c0 16 6 24 8 38"
            stroke="#c98718"
            stroke-width="3"
            fill="none"
          />
        }
      }

      <!-- Schouders in de kleding van de rol. -->
      <path d="M8 124c2-27 22-38 52-38s50 11 52 38z" [attr.fill]="robe()" />
      <path d="M50 74h20v14q-10 10-20 0z" [attr.fill]="skin()" />
      <path d="M50 78q10 9 20 0v4q-10 8-20 0z" fill="#000" opacity="0.15" />

      <!-- Het gezicht. -->
      <ellipse cx="60" cy="58" rx="20" ry="23" [attr.fill]="skin()" />
      <path
        d="M60 58q-4 8 2 8"
        fill="none"
        stroke="#000"
        stroke-opacity="0.28"
        stroke-width="2.4"
        stroke-linecap="round"
      />
      <g fill="#201510">
        <circle cx="52" cy="56" r="2.8" />
        <circle cx="68" cy="56" r="2.8" />
      </g>
      <g fill="#fff">
        <circle cx="53" cy="55" r="0.9" />
        <circle cx="69" cy="55" r="0.9" />
      </g>

      <!-- Wat ervoor hoort: hoed, haar, baard en wat de rol vasthoudt. -->
      @switch (card()) {
        @case ('spy') {
          <path d="M40 50q20-9 40 0v11q-10 7-17-1h-6q-7 8-17 1z" fill="#0c111d" />
          <circle cx="51" cy="56" r="2.8" fill="#fff" />
          <circle cx="69" cy="56" r="2.8" fill="#fff" />
          <path
            d="M60 10C34 10 28 40 30 84c6-6 9-12 10-24 1-20 8-28 20-28s19 8 20 28c1 12 4 18 10 24 2-44-4-74-30-74z"
            fill="#222c43"
          />
          <path
            d="M54 72q6 3 12-1"
            stroke="#7a2e22"
            stroke-width="2.6"
            fill="none"
            stroke-linecap="round"
          />
          <path d="M30 92q30 16 60 0l6 10q-36 18-72 0z" fill="#2f3c59" />
          <path d="M44 104h32v20H44z" fill="#fff3d4" />
          <path d="M44 104l16 11 16-11" fill="none" stroke="#b79a5c" stroke-width="2" />
          <circle cx="60" cy="114" r="4.5" fill="#c01f2e" />
        }
        @case ('guard') {
          <path d="M60 8c12-10 32-6 36 8-10-4-20-2-30 6z" fill="#ffcf4a" />
          <path
            d="M34 54c-2-26 10-38 26-38s28 12 26 38l-7 2c-4-8-10-10-19-10s-15 2-19 10z"
            fill="#cdd6e0"
          />
          <path d="M60 16v30M34 50q26-16 52 0" stroke="#8793a3" stroke-width="3" fill="none" />
          <path d="M34 50l2 26 8 6-2-28zM86 50l-2 26-8 6 2-28z" fill="#aab6c4" />
          <path d="M48 70q12-7 24 0-4 6-12 3-8 3-12-3z" fill="#5a3018" />
          <path d="M26 96q34-16 68 0v28H26z" fill="#b9c4d0" />
          <path d="M60 92v32M30 106h60" stroke="#8290a0" stroke-width="3" />
        }
        @case ('priest') {
          <path d="M36 44C36 22 48 6 60 0c12 6 24 22 24 44-16-8-32-8-48 0z" fill="#fff6df" />
          <path d="M60 2v38M37 36q23-11 46 0" stroke="#e0a92e" stroke-width="5" fill="none" />
          <path d="M60 12v16M53 19h14" stroke="#a8232f" stroke-width="4" />
          <path
            d="M42 66c2 20 10 26 18 28 8-2 16-8 18-28-6 6-10 4-18 4s-12 2-18-4z"
            fill="#eceaf0"
          />
          <path
            d="M54 76q6 3 12 0"
            stroke="#a5563c"
            stroke-width="2.5"
            fill="none"
            stroke-linecap="round"
          />
          <path d="M46 92l14 32 14-32 10 4-10 28H46L36 96z" fill="#e9c35b" />
        }
        @case ('baron') {
          <path d="M80 24c10-20 28-20 34-8-10-2-20 6-26 18z" fill="#ffd35a" />
          <path
            d="M14 44c10-4 16-6 22-7 2-16 8-24 24-24s22 8 24 24c6 1 12 3 22 7-20 8-72 8-92 0z"
            fill="#16281f"
          />
          <path d="M37 33q23 8 46 0v7q-23 8-46 0z" fill="#c9a13c" />
          <circle cx="68" cy="56" r="7" fill="none" stroke="#ffd35a" stroke-width="2.2" />
          <path d="M75 58q4 14 0 26" stroke="#ffd35a" stroke-width="1.5" fill="none" />
          <path
            d="M60 68c-6-5-12-2-20 2 8 6 16 6 20 1 4 5 12 5 20-1-8-4-14-7-20-2z"
            fill="#2c1a10"
          />
          <path d="M44 88l16 14 16-14 6 10-22 16-22-16z" fill="#f4efe2" />
        }
        @case ('handmaid') {
          <path
            d="M38 52c0-14 8-22 22-22s22 8 22 22c-8-8-14-10-22-10s-14 2-22 10z"
            fill="#2a1710"
          />
          <path
            d="M32 42c0-22 14-32 28-32s28 10 28 32c-8-8-18-12-28-12s-20 4-28 12z"
            fill="#fff8f0"
          />
          <path
            d="M30 42q8 6 12-2 4 6 9-1 4 5 9 0 5 5 9 0 5 7 9 1 4 8 12 2"
            stroke="#f2c5d2"
            stroke-width="4"
            fill="none"
            stroke-linecap="round"
          />
          <path
            d="M53 70q7 6 14 0"
            stroke="#5c1f22"
            stroke-width="2.8"
            fill="none"
            stroke-linecap="round"
          />
          <path d="M38 92l22 12 22-12 4 32H34z" fill="#fff8f0" />
          <path d="M60 104l-12-6v12zM60 104l12-6v12z" fill="#ff9fbd" />
          <circle cx="60" cy="104" r="3.5" fill="#d8436f" />
        }
        @case ('prince') {
          <path
            d="M38 54c-2-16 8-26 24-26s22 10 20 24c-4-8-10-10-16-10 2 2 2 4 2 6-10-6-22-4-30 6z"
            fill="#eab04a"
          />
          <path
            d="M40 30l-2-20 11 9 11-14 11 14 11-9-2 20q-20-7-40 0z"
            fill="#ffd34d"
            stroke="#a86b00"
            stroke-width="1.6"
          />
          <circle cx="60" cy="23" r="3.4" fill="#d5284a" />
          <path
            d="M53 70q8 5 14-1"
            stroke="#8a3a2a"
            stroke-width="2.8"
            fill="none"
            stroke-linecap="round"
          />
          <path d="M34 90l52 34H66L24 96z" fill="#ffd34d" />
          <path d="M26 92l12-5 6 8-16 6zM94 92l-12-5-6 8 16 6z" fill="#e7b33a" />
        }
        @case ('chancellor') {
          <path
            d="M36 52c-2-22 10-34 24-34s26 12 24 34c-4-8-8-12-12-14-8 4-16 4-24 0-4 2-8 6-12 14z"
            fill="#fbf9f4"
          />
          <path
            d="M44 28q16 8 32 0M42 38q6 2 8-2M78 38q-6 2-8-2"
            stroke="#d3cdbf"
            stroke-width="2.5"
            fill="none"
          />
          <path
            d="M45 50l11 2M75 50l-11 2"
            stroke="#8b8578"
            stroke-width="3"
            stroke-linecap="round"
          />
          <path d="M53 72h14" stroke="#8a3a2a" stroke-width="2.8" stroke-linecap="round" />
          <path d="M52 86h16l6 34H46z" fill="#fbf9f4" />
          <path d="M60 86v34M50 98h20M48 110h24" stroke="#d3cdbf" stroke-width="2" />
          <path d="M84 118c4-24 14-38 28-46-2 18-10 34-22 46z" fill="#fff" />
          <path d="M84 122L104 84" stroke="#a9a08c" stroke-width="2" />
        }
        @case ('king') {
          <path
            d="M34 36L28 6l16 12L60-2l16 20L92 6l-6 30q-26-9-52 0z"
            fill="#ffd34d"
            stroke="#a86b00"
            stroke-width="2"
          />
          <path d="M34 36q26-9 52 0v6q-26-9-52 0z" fill="#e39a10" />
          <g fill="#d5284a">
            <circle cx="60" cy="24" r="4.5" />
            <circle cx="43" cy="28" r="3" />
            <circle cx="77" cy="28" r="3" />
          </g>
          <path
            d="M38 58c0 30 8 46 22 50 14-4 22-20 22-50-5 9-10 10-14 9-5-4-11-4-16 0-4 1-9 0-14-9z"
            fill="#b9bbc2"
          />
          <path
            d="M54 73q6 3 12 0"
            stroke="#8a3a2a"
            stroke-width="3"
            fill="none"
            stroke-linecap="round"
          />
          <path
            d="M45 49l11 2M75 49l-11 2"
            stroke="#7d7f86"
            stroke-width="3.4"
            stroke-linecap="round"
          />
          <path
            d="M16 104q20-16 30-14 14 16 28 0 10-2 30 14l4 8q-28-10-48 4-20-14-48-4z"
            fill="#fffaf0"
          />
          <path
            d="M28 100l2 6M40 97l1 6M80 97l-1 6M92 100l-2 6"
            stroke="#2c2320"
            stroke-width="3"
            stroke-linecap="round"
          />
        }
        @case ('countess') {
          <path
            d="M38 54c-2-16 8-24 22-24s24 8 22 24c-6-10-12-13-22-13s-16 3-22 13z"
            fill="#2b1420"
          />
          <path
            d="M38 30q22-11 44 0"
            stroke="#fff4e0"
            stroke-width="3.6"
            stroke-dasharray="0.1 6"
            stroke-linecap="round"
            fill="none"
          />
          <path
            d="M47 50q5-3 9 0M64 50q5-3 9 0"
            stroke="#2b1420"
            stroke-width="2.2"
            fill="none"
            stroke-linecap="round"
          />
          <path d="M54 70q6-4 12 0-6 6-12 0z" fill="#b3122f" />
          <circle cx="73" cy="66" r="1.5" fill="#2b1420" />
          <path
            d="M46 84q14 14 28 0"
            stroke="#fff4e0"
            stroke-width="4"
            stroke-dasharray="0.1 5.4"
            stroke-linecap="round"
            fill="none"
          />
          <path d="M92 122L66 92c12-12 36-14 48 2z" fill="#f5cc7f" />
          <path
            d="M92 122L74 88M92 122L86 84M92 122l8-37M92 122l17-33"
            stroke="#a06a1c"
            stroke-width="2"
          />
        }
        @case ('princess') {
          <path
            d="M38 56c-3-18 8-28 22-28s25 10 22 28c-5-12-12-16-20-17-8 2-18 6-24 17z"
            fill="#ffcf5a"
          />
          <path
            d="M40 31l4-13 8 8 8-17 8 17 8-8 4 13q-20-8-40 0z"
            fill="#fff"
            stroke="#e59ab3"
            stroke-width="1.8"
          />
          <circle cx="60" cy="22" r="3.6" fill="#ff4f86" />
          <path
            d="M47 52l4-3M73 52l-4-3"
            stroke="#201510"
            stroke-width="2"
            stroke-linecap="round"
          />
          <g fill="#ff8fab" opacity="0.6">
            <circle cx="47" cy="65" r="4" />
            <circle cx="73" cy="65" r="4" />
          </g>
          <path d="M54 70q6 7 12 0z" fill="#c22350" />
          <path d="M36 92q24 16 48 0l4 8q-28 18-56 0z" fill="#fff" />
          <path d="M60 112c-9-9-4-16 0-11 4-5 9 2 0 11z" fill="#ff4f86" />
        }
      }
    </svg>
  `,
})
export class CourtArt {
  readonly card = input.required<CourtCard>();

  protected readonly tone = computed(() => COURT_TONES[this.card()]);
  protected readonly skin = computed(() => SKINS[this.card()]);
  protected readonly robe = computed(() => ROBES[this.card()]);
}

const ROBES: Readonly<Record<CourtCard, string>> = {
  spy: '#1b2438',
  guard: '#7c1f1b',
  priest: '#3a2a73',
  baron: '#123b2b',
  handmaid: '#7c3355',
  prince: '#123f70',
  chancellor: '#2a1d12',
  king: '#7b0f22',
  countess: '#43134e',
  princess: '#f3a5bf',
};
