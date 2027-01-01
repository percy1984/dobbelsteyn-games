import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Fx } from '../../core/fx/fx';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Avatar } from '../../shared/avatar/avatar';
import { HOLES, ISLAND_SIZE, IslandDrawing, OVERVIEW_PEG, Peg, Place, Side } from './island';

/** De kijk op het spel, zoals `FireAndIce::view()` op de server hem geeft. */
export interface VuurEnIjsView {
  readonly fireSeat: number;
  readonly iceSeat: number;
  /** Zeven eilanden van zeven plekken. */
  readonly islands: readonly (readonly (Side | null)[])[];
  readonly owners: readonly (Side | null)[];
  readonly turnSeat: number | null;
  readonly winnerSeat: number | null;
  /** De drie eilanden waarmee gewonnen is. */
  readonly line: readonly number[] | null;
  readonly lastMove: {
    readonly seat: number;
    readonly from: Place;
    readonly to: Place;
  } | null;
  /** Wie een beurt moest overslaan, tot die speler weer gezet heeft. */
  readonly skippedSeat: number | null;
}

/** De namen van de plekken, voor eilanden en voor plekken op een eiland. */
const PLACE_KEYS = [0, 1, 2, 3, 4, 5, 6].map(
  (index) => `game.vuur-en-ijs.place.${index}` as TranslationKey,
);

/**
 * Het bord van Vuur en IJs: een overzicht van de zeven eilanden en een vergroting van één eiland. Je kiest
 * in de vergroting een pion; daarna kies je een plek op hetzelfde eiland, of in het overzicht een ander
 * eiland (daar kan de pion maar naar één plek). Nog een keer tikken zet.
 */
@Component({
  selector: 'dg-vuur-en-ijs',
  imports: [Avatar, IslandDrawing, Peg],
  styleUrl: './vuur-en-ijs.scss',
  template: `
    @if (state(); as state) {
      <div class="vuur">
        <ul class="duel">
          @for (player of players(); track player.side) {
            <li
              class="duel__side"
              [class.duel__side--turn]="player.turn"
              [class.vuur__player--me]="player.me"
              [attr.data-side]="player.side"
              [attr.aria-current]="player.turn ? 'true' : null"
            >
              <dg-avatar [name]="player.name" [bot]="player.bot" [seat]="player.seat" />
              <span class="duel__name">
                <span class="sr-only">{{ player.label }}</span>
                <span aria-hidden="true">{{ player.name }}</span>
                @if (player.me) {
                  <span class="duel__you" aria-hidden="true">({{ i18n.t('lobby.you') }})</span>
                }
              </span>
              <svg class="vuur__side alive" viewBox="-20 -20 40 40" aria-hidden="true">
                <g [dgPeg]="player.side"></g>
              </svg>
            </li>
          }
        </ul>
        <p class="vuur__message" aria-live="polite">{{ message() }}</p>

        <div class="vuur__play">
          <div
            #overview
            class="overview"
            role="group"
            tabindex="-1"
            [attr.aria-label]="i18n.t('game.vuur-en-ijs.overview')"
          >
            <svg
              class="overview__lines"
              viewBox="0 0 6 4"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              @for (layer of ['glow', 'beam', 'flow']; track layer) {
                <path
                  class="overview__{{ layer }}"
                  d="M3 .5L1 3.5H5ZM3 .5V3.5M1 3.5L3 2.5L4 1.5M5 3.5L3 2.5L2 1.5M2 1.5H4L3 3.5Z"
                />
              }
            </svg>
            @for (cells of state.islands; track $index) {
              @let island = $index;
              <button
                type="button"
                class="overview__island"
                [class.overview__island--target]="targetOn(island) !== null"
                [attr.data-island]="island"
                [attr.aria-current]="open() === island"
                [attr.aria-label]="islandLabel(island)"
                (click)="chooseIsland(island)"
              >
                <dg-vuur-en-ijs-island
                  [cells]="cells"
                  [owner]="state.owners[island]"
                  [alive]="!!state.line"
                  [highlight]="state.line ? state.line.includes(island) : open() === island"
                  [targets]="targetsOn(island)"
                  [source]="open() === island ? source() : null"
                  [picked]="pickedOn(island)"
                  [pickedSide]="mySide()"
                  [last]="lastOn(island)"
                />
              </button>
            }
          </div>

          <div
            class="zoom"
            role="group"
            [attr.aria-label]="i18n.t('game.vuur-en-ijs.zoom', { island: placeName(open()) })"
          >
            <dg-vuur-en-ijs-island
              [alive]="true"
              [cells]="state.islands[open()]"
              [owner]="state.owners[open()]"
              [targets]="targetsOn(open())"
              [source]="source()"
              [picked]="pickedOn(open())"
              [pickedSide]="mySide()"
              [last]="lastOn(open())"
            />
            @for (hole of holes; track $index) {
              <button
                type="button"
                class="zoom__hole"
                [style.left.%]="hole.left"
                [style.top.%]="hole.top"
                [disabled]="!canChoose($index)"
                [attr.aria-pressed]="source() === $index || pickedOn(open()) === $index"
                [attr.aria-label]="holeLabel($index)"
                (click)="chooseHole($index)"
              ></button>
            }
          </div>
        </div>

        <details class="vuur__help">
          <summary>{{ i18n.t('game.vuur-en-ijs.help') }}</summary>
          <p>{{ i18n.t('game.vuur-en-ijs.help.goal') }}</p>
          <p>{{ i18n.t('game.vuur-en-ijs.help.move') }}</p>
          <p>{{ i18n.t('game.vuur-en-ijs.help.swap') }}</p>
        </details>
      </div>
    }
  `,
})
export class VuurEnIjs {
  protected readonly i18n = inject(I18n);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  /** Geen zetlog nodig: de laatste zet staat in de view. */
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly overview = viewChild<ElementRef<HTMLElement>>('overview');
  private readonly injector = inject(Injector);

  protected readonly holes = HOLES.map(({ x, y }) => ({
    left: (x / ISLAND_SIZE.width) * 100,
    top: (y / ISLAND_SIZE.height) * 100,
  }));

  protected readonly state = computed(() => this.view() as VuurEnIjsView | undefined);
  protected readonly mySide = computed((): Side | null => {
    const state = this.state();
    return state?.fireSeat === this.mySeatNo()
      ? 'fire'
      : state?.iceSeat === this.mySeatNo()
        ? 'ice'
        : null;
  });
  private readonly myTurn = computed(
    () => !this.disabled() && this.activeSeats().includes(this.mySeatNo()),
  );

  protected readonly players = computed(() => {
    const state = this.state();
    return (['fire', 'ice'] as const).map((side) => {
      const seatNo = (side === 'fire' ? state?.fireSeat : state?.iceSeat) ?? -1;
      const me = seatNo === this.mySeatNo();
      const seat = this.seats().find((other) => other.seatNo === seatNo);
      const you = me ? ` (${this.i18n.t('lobby.you')})` : '';
      return {
        side,
        me,
        name: seat?.name ?? '',
        seat: seatNo,
        bot: seat?.kind === 'bot',
        turn: !this.result() && state?.turnSeat === seatNo,
        label: `${this.sideName(side)}: ${seat?.name ?? ''}${you}`,
      };
    });
  });

  /** De stand als tekst: verandert alleen bij een echte zet, niet bij elk poll-antwoord. */
  private readonly position = computed(() => JSON.stringify(this.state()?.islands));

  /** Het vergrote eiland. Begint in het midden, want daar staat de eerste pion. */
  protected readonly open = signal(4);

  /** De gekozen pion: een plek op het vergrote eiland. Vervalt bij een ander eiland of een nieuwe stand. */
  protected readonly source = linkedSignal<{ position: string; open: number }, number | null>({
    source: () => ({ position: this.position(), open: this.open() }),
    computation: () => null,
  });

  /** De gekozen bestemming, die je nog moet bevestigen. Vervalt samen met de pion. */
  protected readonly picked = linkedSignal<
    { position: string; open: number; source: number | null },
    Place | null
  >({
    source: () => ({ position: this.position(), open: this.open(), source: this.source() }),
    computation: () => null,
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (!state) {
      return '';
    }
    const picked = this.picked();
    if (picked) {
      return this.i18n.t('game.vuur-en-ijs.confirm', {
        island: this.placeName(picked[0]),
        hole: this.placeName(picked[1]),
      });
    }
    if (this.source() !== null) {
      return this.i18n.t('game.vuur-en-ijs.chooseTarget');
    }
    const parts = [this.lastMoveText()];
    if (this.activeSeats().includes(this.mySeatNo())) {
      parts.push(
        state.islands[this.open()].includes(this.mySide())
          ? this.i18n.t('game.vuur-en-ijs.choosePeg')
          : this.i18n.t('game.vuur-en-ijs.chooseIsland'),
      );
    }
    return parts.filter(Boolean).join(' ');
  });

  constructor() {
    const fx = inject(Fx);
    let before: { position: string; owners: string } | null = null;
    afterRenderEffect(() => {
      const state = this.state();
      const position = this.position();
      if (!state) {
        return;
      }
      const owners = JSON.stringify(state.owners);
      if (before && before.position !== position) {
        fx.play(before.owners === owners ? 'place' : 'boom');
        if (state.lastMove) {
          this.fly(state.lastMove.from, state.lastMove.to);
        }
      }
      before = { position, owners };
    });
  }

  /** Laat de verzette pion in het overzicht van zijn oude naar zijn nieuwe plek vliegen. */
  private fly(from: Place, to: Place): void {
    const overview = this.overview()?.nativeElement;
    const islandAt = (island: number) =>
      overview?.querySelector<HTMLElement>(`[data-island="${island}"]`);
    const target = islandAt(to[0]);
    const peg = target?.querySelector<SVGElement>(`[data-hole="${to[1]}"]`);
    const drawings = [islandAt(from[0]), target].map((island) =>
      island?.querySelector('svg')?.getBoundingClientRect(),
    );
    const [start, end] = drawings;
    const calm =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!target || !peg || !start || !end || calm || typeof peg.animate !== 'function') {
      return;
    }
    // In de eenheden van de tekening: daarin rekent een SVG-groep.
    const scale = ISLAND_SIZE.width / end.width;
    const x = ((start.x - end.x) * scale + HOLES[from[1]].x - HOLES[to[1]].x) / OVERVIEW_PEG;
    const y = ((start.y - end.y) * scale + HOLES[from[1]].y - HOLES[to[1]].y) / OVERVIEW_PEG;
    const timing = { duration: 560, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' };
    target.animate([{ zIndex: 3 }, { zIndex: 3 }], timing);
    peg.animate(
      [
        { transform: `translate(${x}px, ${y}px)` },
        { transform: `translate(${x / 2}px, ${y / 2 - 50}px) scale(2.4)`, offset: 0.5 },
        { transform: 'scale(1.25, 0.75)', offset: 0.85 },
        { transform: 'none' },
      ],
      timing,
    );
  }

  /** De plekken op dit eiland waar de gekozen pion heen mag. */
  protected targetsOn(island: number): readonly number[] {
    const source = this.source();
    const cells = this.state()?.islands[island];
    if (source === null || !cells) {
      return [];
    }
    const reachable = island === this.open() ? [0, 1, 2, 3, 4, 5, 6] : [source];
    return reachable.filter((hole) => !cells[hole]);
  }

  /** De enige plek op een ander eiland waar de gekozen pion heen mag; null als dat niet kan. */
  protected targetOn(island: number): number | null {
    return island === this.open() ? null : (this.targetsOn(island)[0] ?? null);
  }

  protected pickedOn(island: number): number | null {
    const picked = this.picked();
    return picked?.[0] === island ? picked[1] : null;
  }

  protected lastOn(island: number): number | null {
    const to = this.state()?.lastMove?.to;
    return to?.[0] === island ? to[1] : null;
  }

  protected canChoose(hole: number): boolean {
    return (
      this.myTurn() &&
      (this.targetsOn(this.open()).includes(hole) ||
        this.state()?.islands[this.open()][hole] === this.mySide())
    );
  }

  protected chooseHole(hole: number): void {
    if (!this.canChoose(hole)) {
      return;
    }
    if (this.targetsOn(this.open()).includes(hole)) {
      void this.chooseTarget([this.open(), hole]);
    } else {
      // Een eigen pion: kiezen, of weer loslaten.
      this.source.update((source) => (source === hole ? null : hole));
    }
  }

  protected chooseIsland(island: number): void {
    const hole = this.targetOn(island);
    if (hole !== null && this.myTurn()) {
      void this.chooseTarget([island, hole]);
    } else {
      this.open.set(island);
    }
  }

  private async chooseTarget(target: Place): Promise<void> {
    const source = this.source();
    const picked = this.picked();
    if (source === null) {
      return;
    }
    if (picked?.[0] !== target[0] || picked[1] !== target[1]) {
      this.picked.set(target);
      return;
    }
    const button = document.activeElement as HTMLElement | null;
    await this.submit()({ type: 'move', from: [this.open(), source], to: target });
    // Gelukt: houd de focus bij het bord. Mislukt: de keuze staat er nog, dus terug naar dezelfde knop.
    afterNextRender(
      () =>
        (this.picked() ? button : this.overview()?.nativeElement)?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  /** Bijvoorbeeld "Eiland midden, van vuur. Vuur: boven, midden. IJs: geen.". */
  protected islandLabel(island: number): string {
    const state = this.state();
    const owner = state?.owners[island];
    const holesOf = (side: Side): string =>
      (state?.islands[island] ?? [])
        .flatMap((cell, hole) => (cell === side ? [this.placeName(hole)] : []))
        .join(', ') || this.i18n.t('game.vuur-en-ijs.none');
    const contents = this.i18n.t(
      owner ? 'game.vuur-en-ijs.island.owned' : 'game.vuur-en-ijs.island.open',
      {
        island: this.placeName(island),
        owner: owner ? this.sideName(owner) : '',
        fire: holesOf('fire'),
        ice: holesOf('ice'),
      },
    );
    const target = this.targetOn(island);
    if (target === null || !this.myTurn()) {
      return contents;
    }
    const move = this.i18n.t('game.vuur-en-ijs.island.target', {
      island: this.placeName(island),
      hole: this.placeName(target),
    });
    return `${move}. ${contents}`;
  }

  protected holeLabel(hole: number): string {
    const side = this.state()?.islands[this.open()][hole];
    return this.i18n.t('game.vuur-en-ijs.hole', {
      hole: this.placeName(hole),
      state: side ? this.sideName(side) : this.i18n.t('game.vuur-en-ijs.empty'),
    });
  }

  protected placeName(index: number): string {
    return this.i18n.t(PLACE_KEYS[index]);
  }

  private sideName(side: Side): string {
    return this.i18n.t(side === 'fire' ? 'game.vuur-en-ijs.fire' : 'game.vuur-en-ijs.ice');
  }

  private lastMoveText(): string {
    const last = this.state()?.lastMove;
    if (!last) {
      return '';
    }
    const params = {
      name: this.nameOf(last.seat),
      island: this.placeName(last.from[0]),
      toIsland: this.placeName(last.to[0]),
      hole: this.placeName(last.from[1]),
      toHole: this.placeName(last.to[1]),
    };
    const text = this.i18n.t(
      last.from[0] === last.to[0] ? 'game.vuur-en-ijs.last.same' : 'game.vuur-en-ijs.last.other',
      params,
    );
    const skipped = this.state()?.skippedSeat ?? null;
    if (skipped === null) {
      return text;
    }
    const notice =
      skipped === this.mySeatNo()
        ? this.i18n.t('game.vuur-en-ijs.skipped.you')
        : this.i18n.t('game.vuur-en-ijs.skipped.other', { name: this.nameOf(skipped) });
    return `${text} ${notice}`;
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }
}
