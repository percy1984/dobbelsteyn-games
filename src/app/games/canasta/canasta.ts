import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { TranslationKey } from '../../core/i18n/nl';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { Modal } from '../../shared/modal/modal';
import { cardLabel } from '../cards/card-label';
import { CardPreferences } from '../cards/card-preferences';
import { Rank, rankLabel } from '../cards/card.models';
import { PlayingCard } from '../cards/playing-card';
import { TablePlayback } from '../shared/table-playback';
import {
  MeldGroup,
  canastaKind,
  isMeld,
  isRedThree,
  isWild,
  mergeGroups,
  pileKey,
  valueOf,
  wildCount,
  without,
} from './canasta-rules';
import { CanastaSummary, SideScore } from './canasta-summary';

interface PlayerView {
  readonly seat: number;
  readonly side: number;
  readonly cards: number;
}

interface SideView {
  readonly total: number;
  readonly melds: readonly MeldGroup[];
  readonly redThrees: number;
  readonly redPoints: number;
  readonly minimum: number;
}

/** De kijk op het spel, zoals `Canasta::view()` op de server hem geeft. */
export interface CanastaView {
  readonly variant: '1v1' | '1v1v1' | '2v2';
  readonly round: number;
  readonly phase: 'draw' | 'play' | 'answer' | 'over';
  readonly settings: { readonly target: string; readonly askPartner?: 'on' | 'off' };
  readonly turnSeat: number | null;
  readonly stock: number;
  readonly pile: {
    readonly top: string | null;
    /** Hoeveel kaarten er van de stapel te pakken zijn. */
    readonly reachable: number;
    readonly blocked: number;
    /** De rode drie waar alles onder vast ligt. */
    readonly barrier: string | null;
    readonly frozen: boolean;
  };
  readonly players: readonly PlayerView[];
  readonly sides: readonly SideView[];
  readonly hand: readonly string[];
  /** Waarmee je de bovenste kaart van de stapel kunt gebruiken, beste keuze eerst. */
  readonly takeOptions: readonly (readonly string[])[];
  readonly redPlayed: boolean;
  readonly canAsk: boolean;
  readonly answer: boolean | null;
  readonly last: boolean;
}

interface Table {
  readonly round: number;
  readonly seat: number | null;
  readonly stock: number;
  readonly top: string | null;
  readonly reachable: number;
  readonly blocked: number;
  readonly barrier: string | null;
  readonly players: readonly PlayerView[];
  readonly sides: readonly SideView[];
}

interface Summary {
  readonly round: number;
  readonly out: number | null;
  readonly scores: readonly SideScore[];
}

/** Waarom iets niet kan; de sleutel van de uitleg. */
type Refusal = 'wildOnly' | 'oneRank' | 'invalid' | 'keepOne' | 'keepTwo' | 'blackThrees' | null;

const EVENT_MS: Readonly<Record<string, number>> = {
  dealt: 700,
  reshuffled: 1200,
  drew: 600,
  tookPile: 1100,
  melded: 1100,
  redThree: 1300,
  discarded: 900,
  turnEnded: 500,
  asked: 1200,
  answered: 1400,
};

/**
 * De tafel van Canasta, voor alle drie de varianten. De hand ligt per rang op een stapel: elke tik kiest
 * een kaart meer. Eerste combinaties van een ronde leg je klaar tot ze samen genoeg punten zijn.
 */
@Component({
  selector: 'dg-canasta',
  imports: [CanastaSummary, Modal, PlayingCard],
  styleUrl: './canasta.scss',
  template: `
    @if (state(); as state) {
      <div class="canasta" [class.canasta--summary]="summary()">
        <div class="bar">
          <button type="button" class="bar__help" (click)="helpOpen.set(true)">
            <span aria-hidden="true">?</span>
            <span class="sr-only">{{ i18n.t('game.canasta.help') }}</span>
          </button>
          <p class="meta">{{ metaText() }}</p>
        </div>
        @if (summary(); as summary) {
          <p class="message" aria-live="polite">{{ summaryText() }}</p>
          <dg-canasta-summary
            [caption]="i18n.t('game.canasta.roundDone', { round: summary.round })"
            [scores]="summary.scores"
            [seats]="seats()"
            [next]="waiting() !== null"
            (proceed)="proceed()"
          />
        } @else {
          <div
            class="sides"
            role="group"
            tabindex="0"
            [attr.aria-label]="i18n.t('game.canasta.players')"
          >
            @for (side of sides(); track side.index) {
              <section class="side" [class.side--mine]="side.mine" [attr.aria-label]="side.label">
                <p class="side__head">
                  @for (player of side.players; track player.seat) {
                    <span
                      class="player"
                      [class.player--turn]="player.turn"
                      [attr.aria-current]="player.turn ? 'true' : null"
                    >
                      <span class="player__name">{{ player.name }}</span>
                      <span class="player__cards">
                        <span aria-hidden="true">{{ player.cards }}</span>
                        <span class="sr-only">{{
                          i18n.t('game.canasta.cardsInHand', { count: player.cards })
                        }}</span>
                      </span>
                    </span>
                  }
                  <span class="side__total">{{
                    i18n.t(side.redPoints ? 'game.canasta.totalRed' : 'game.canasta.total', {
                      total: side.total,
                      red: side.redPoints,
                    })
                  }}</span>
                </p>
                <ul class="melds" [attr.aria-label]="i18n.t('game.canasta.melds')">
                  @for (meld of side.melds; track meld.rank) {
                    <li>
                      @if (side.mine) {
                        <button
                          type="button"
                          class="meld meld--{{ meld.kind }}"
                          [class.meld--staged]="meld.staged"
                          [class.meld--target]="meld.target"
                          [disabled]="!meld.target"
                          (click)="addTo(meld.rank)"
                        >
                          <span class="sr-only">{{ meld.label }}</span>
                          <strong aria-hidden="true">{{ meld.short }}</strong
                          ><span aria-hidden="true">×{{ meld.count }}</span>
                          @if (meld.wild) {
                            <span class="meld__wild" aria-hidden="true">+{{ meld.wild }}</span>
                          }
                        </button>
                      } @else {
                        <span class="meld meld--{{ meld.kind }}">
                          <span class="sr-only">{{ meld.label }}</span>
                          <strong aria-hidden="true">{{ meld.short }}</strong
                          ><span aria-hidden="true">×{{ meld.count }}</span>
                          @if (meld.wild) {
                            <span class="meld__wild" aria-hidden="true">+{{ meld.wild }}</span>
                          }
                        </span>
                      }
                    </li>
                  } @empty {
                    <li class="melds__empty">{{ i18n.t('game.canasta.noMelds') }}</li>
                  }
                </ul>
              </section>
            }
          </div>

          <div
            #board
            class="middle"
            role="group"
            tabindex="-1"
            [attr.aria-label]="i18n.t('game.canasta.table')"
          >
            <div class="stack">
              <div class="stack__card">
                @if (table().stock > 0) {
                  <dg-card />
                }
              </div>
              <span class="stack__count">{{
                i18n.t('game.canasta.stock', { count: table().stock })
              }}</span>
            </div>
            <div class="stack">
              <div class="stack__card">
                @if (table().barrier; as barrier) {
                  <dg-card class="stack__barrier" [card]="barrier" />
                }
                @if (topCard(); as top) {
                  <dg-card class="stack__top" [card]="top" />
                }
              </div>
              <span class="stack__count">{{ pileText() }}</span>
            </div>
            <div class="talk">
              <p class="message" aria-live="polite">{{ message() }}</p>
            </div>
          </div>

          <div class="actions">
            @if (myTurn()) {
              @switch (state.phase) {
                @case ('answer') {
                  <button type="button" class="button" (click)="answer(true)">
                    {{ i18n.t('game.canasta.yes') }}
                  </button>
                  <button type="button" class="button button--secondary" (click)="answer(false)">
                    {{ i18n.t('game.canasta.no') }}
                  </button>
                }
                @case ('draw') {
                  <button type="button" class="button" (click)="send({ type: 'draw' })">
                    {{ i18n.t('game.canasta.draw') }}
                  </button>
                  @if (take(); as take) {
                    <button
                      type="button"
                      class="button button--secondary"
                      [disabled]="!take.allowed"
                      (click)="takePile()"
                    >
                      {{ i18n.t('game.canasta.take', { count: state.pile.reachable }) }}
                    </button>
                  }
                }
                @case ('play') {
                  @if (redThree(); as red) {
                    <button
                      type="button"
                      class="button button--red"
                      (click)="send({ type: 'playRedThree', card: red })"
                    >
                      {{ i18n.t('game.canasta.playRed') }}
                    </button>
                  }
                  @if (state.redPlayed) {
                    <button
                      type="button"
                      class="button button--secondary"
                      (click)="send({ type: 'endTurn' })"
                    >
                      {{ i18n.t('game.canasta.endTurn') }}
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="button button--secondary"
                      [disabled]="discardCard() === null"
                      (click)="discard()"
                    >
                      {{
                        i18n.t(
                          state.hand.length === 1 ? 'game.canasta.goOut' : 'game.canasta.discard'
                        )
                      }}
                    </button>
                  }
                  @if (state.canAsk) {
                    <button
                      type="button"
                      class="button button--secondary"
                      (click)="send({ type: 'askOut' })"
                    >
                      {{ i18n.t('game.canasta.ask') }}
                    </button>
                  }
                }
              }
              @if (canChoose()) {
                <button
                  type="button"
                  class="button"
                  [disabled]="chosenGroups().length === 0"
                  (click)="meld()"
                >
                  {{ i18n.t(completes() ? 'game.canasta.meld' : 'game.canasta.stage') }}
                </button>
              }
              @if (staged().length) {
                <button type="button" class="button button--secondary" (click)="staged.set([])">
                  {{ i18n.t('game.canasta.unstage') }}
                </button>
              }
            }
          </div>

          <div
            class="hand"
            role="group"
            [attr.aria-label]="i18n.t('game.canasta.hand')"
            [style.--columns]="columns()"
          >
            @for (pile of piles(); track pile.key) {
              <button
                type="button"
                class="pile"
                [class.pile--selected]="pile.selected > 0"
                [class.pile--red]="pile.key === 'red'"
                [disabled]="!canChoose() || pile.max === 0"
                (click)="choose(pile.key, pile.max)"
              >
                <span class="sr-only">{{ pile.label }}</span>
                <dg-card aria-hidden="true" [card]="pile.card" />
                @if (pile.selected || pile.count > 1) {
                  <span class="pile__count" aria-hidden="true">{{
                    pile.selected ? pile.selected + '/' + pile.count : pile.count
                  }}</span>
                }
              </button>
            }
          </div>
        }

        <dg-modal
          [title]="i18n.t('game.canasta.help')"
          [open]="helpOpen()"
          (closed)="helpOpen.set(false)"
        >
          <p>{{ i18n.t('game.canasta.help.turn') }}</p>
          <p>{{ i18n.t('game.canasta.help.meld') }}</p>
          <p>{{ i18n.t('game.canasta.help.pile') }}</p>
          <p>{{ i18n.t('game.canasta.help.red') }}</p>
          <p>{{ i18n.t('game.canasta.help.out') }}</p>
          <p>{{ i18n.t('game.canasta.help.score') }}</p>
        </dg-modal>
      </div>
    }
  `,
})
export class Canasta {
  protected readonly i18n = inject(I18n);
  private readonly prefs = inject(CardPreferences);

  // De inputs van het spelcontract (zie `GameComponentInputs`).
  readonly view = input<unknown>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input.required<(move: unknown) => Promise<void>>();

  private readonly board = viewChild<ElementRef<HTMLElement>>('board');
  private readonly injector = inject(Injector);

  protected readonly state = computed(() => this.view() as CanastaView | undefined);
  private readonly announcement = signal('');
  private readonly current = computed<Table>(() => {
    const state = this.state();
    return {
      round: state?.round ?? 0,
      seat: state?.turnSeat ?? null,
      stock: state?.stock ?? 0,
      top: state?.pile.top ?? null,
      reachable: state?.pile.reachable ?? 0,
      blocked: state?.pile.blocked ?? 0,
      barrier: state?.pile.barrier ?? null,
      players: state?.players ?? [],
      sides: state?.sides ?? [],
    };
  });
  private readonly playback = new TablePlayback<Table>(
    this.events,
    this.current,
    (event) => this.playEvent(event),
    () => this.announcement.set(''),
  );
  protected readonly table = this.playback.table;
  protected readonly helpOpen = signal(false);

  /** De telling waar je op "Volgende ronde" moet drukken. */
  protected readonly waiting = signal<Summary | null>(null);
  private continueRound: (() => void) | null = null;
  protected readonly summary = computed<Summary | null>(() => {
    if (this.waiting()) {
      return this.waiting();
    }
    if (this.playback.playing() || this.state()?.phase !== 'over') {
      return null;
    }
    const last = [...this.events()].reverse().find((event) => event.type === 'roundEnded');
    return last ? (last as unknown as Summary) : null;
  });

  protected readonly myTurn = computed(
    () =>
      !this.disabled() && !this.playback.playing() && this.activeSeats().includes(this.mySeatNo()),
  );
  private readonly mySide = computed(
    () => this.state()?.players.find((player) => player.seat === this.mySeatNo())?.side ?? -1,
  );
  private readonly side = computed(() => this.state()?.sides[this.mySide()]);
  private readonly opened = computed(() => (this.side()?.melds.length ?? 0) > 0);

  // Je keuze blijft staan zolang jouw kaarten en de fase niet veranderen.
  private readonly position = computed(() => {
    const state = this.state();
    return JSON.stringify([state?.round, state?.phase, state?.turnSeat, state?.hand]);
  });
  /** Gekozen aantal per stapel in de hand. */
  private readonly selection = linkedSignal<string, ReadonlyMap<string, number>>({
    source: this.position,
    computation: () => new Map(),
  });
  /** Klaargelegde combinaties: nog niet verstuurd, want samen nog te weinig punten. */
  protected readonly staged = linkedSignal<string, readonly MeldGroup[]>({
    source: this.position,
    computation: () => [],
  });

  private readonly stagedCards = computed(() => this.staged().flatMap((group) => group.cards));
  private readonly handLeft = computed(() => without(this.state()?.hand ?? [], this.stagedCards()));
  protected readonly redThree = computed(() => this.state()?.hand.find(isRedThree) ?? null);

  /** Voor de stapel moet je soms al combinaties klaarleggen om aan het minimum te komen. */
  protected readonly canChoose = computed(() => {
    const phase = this.state()?.phase;
    return (
      this.myTurn() &&
      (phase === 'play' || (phase === 'draw' && !this.opened() && this.take() !== null))
    );
  });

  /** Wat er gebeurt als je de stapel pakt; null als dat niet kan. */
  protected readonly take = computed(() => {
    const state = this.state();
    const cards = state?.takeOptions[0];
    const top = state?.pile.top;
    if (!state || state.phase !== 'draw' || !cards || !top) {
      return null;
    }
    const points = valueOf([top, ...cards, ...this.stagedCards()]);
    const base = [top, ...cards];
    // De rest van de stapel; bij een stapel van een kaart nog een van de stok, als die er is.
    const drawn = state.pile.reachable - 1 || Math.min(1, state.stock + state.pile.blocked);
    const left = state.hand.length - cards.length - this.stagedCards().length + drawn;
    const melds = mergeGroups(this.side()?.melds ?? [], [
      { rank: top[1], cards: base },
      ...this.staged(),
    ]);
    const enoughPoints = this.opened() || points >= (this.side()?.minimum ?? 0);
    const enoughCards = left >= 2 || (left === 1 && this.mayGoOut(melds));
    return {
      cards,
      rank: top[1],
      base,
      points,
      enoughPoints,
      allowed: enoughPoints && enoughCards,
    };
  });

  protected readonly piles = computed(() => {
    const state = this.state();
    // Tijdens het naspelen van de vorige ronde zijn de nieuwe kaarten nog niet gedeeld.
    if (!state || this.table().round !== state.round) {
      return [];
    }
    const reserved = this.take()?.cards ?? [];
    const groups = new Map<string, string[]>();
    for (const card of this.handLeft()) {
      const key = pileKey(card);
      groups.set(key, [...(groups.get(key) ?? []), card]);
    }
    return [...groups].map(([key, cards]) => {
      const max =
        key === 'red' ? 0 : cards.length - reserved.filter((card) => pileKey(card) === key).length;
      const selected = Math.min(this.selection().get(key) ?? 0, Math.max(max, 0));
      const name = this.pileName(key);
      return {
        key,
        card: cards[0],
        cards,
        count: cards.length,
        max: Math.max(max, 0),
        selected,
        label: this.i18n.t(selected ? 'game.canasta.pile.selected' : 'game.canasta.pile', {
          name,
          count: cards.length,
          selected,
        }),
      };
    });
  });

  /** De hand past altijd in twee rijen. */
  protected readonly columns = computed(() => Math.max(7, Math.ceil(this.piles().length / 2)));

  private readonly chosen = computed(() =>
    this.piles().flatMap(({ cards, selected }) => cards.slice(0, selected)),
  );

  /** De groepen die je keuze vormt, en waarom die (nog) niet neergelegd kunnen worden. */
  private readonly attempt = computed<{ groups: readonly MeldGroup[]; refusal: Refusal }>(() => {
    const chosen = this.chosen();
    const wild = chosen.filter(isWild);
    const ranks = [...new Set(chosen.filter((card) => !isWild(card)).map((card) => card[1]))];
    if (chosen.length === 0) {
      return { groups: [], refusal: null };
    }
    const take = this.take();
    if (ranks.length === 0 && take) {
      // Een wilde kaart bij de combinatie die met de bovenste kaart van de stapel ontstaat.
      ranks.push(take.rank);
    }
    if (ranks.length === 0) {
      return { groups: [], refusal: 'wildOnly' };
    }
    if (ranks.length > 1 && wild.length > 0) {
      return { groups: [], refusal: 'oneRank' };
    }
    const groups = ranks.map((rank) => ({
      rank,
      cards: chosen.filter((card) => isWild(card) || card[1] === rank),
    }));
    const refusal = this.refusalFor(groups);
    return { groups: refusal ? [] : groups, refusal };
  });
  protected readonly chosenGroups = computed(() => this.attempt().groups);

  /** Worden de combinaties met deze keuze echt neergelegd, of alleen klaargelegd? */
  protected readonly completes = computed(() => this.isEnough(this.chosenGroups()));

  protected readonly discardCard = computed(() => {
    const state = this.state();
    const [card, ...more] = this.chosen();
    if (!state || state.phase !== 'play' || state.redPlayed || !card || more.length > 0) {
      return null;
    }
    return state.hand.length > 1 || this.mayGoOut(this.side()?.melds ?? []) ? card : null;
  });

  protected readonly sides = computed(() => {
    const table = this.table();
    const wild = this.chosen();
    return (
      table.sides
        .map((side, index) => {
          const mine = index === this.mySide();
          const players = table.players
            .filter((player) => player.side === index)
            .map((player) => ({
              ...player,
              name: this.nameOf(player.seat),
              turn: player.seat === table.seat,
            }));
          const take = this.take();
          const staged = (mine ? this.staged() : []).map((group) =>
            group.rank === take?.rank
              ? { rank: group.rank, cards: [...take.base, ...group.cards] }
              : group,
          );
          const melds = mergeGroups(side.melds, staged).map(({ rank, cards }) => {
            const kind = canastaKind(cards);
            return {
              rank,
              short: rankLabel(rank as Rank, this.prefs.letters()),
              count: cards.length,
              wild: wildCount(cards),
              kind: kind ?? 'open',
              staged: staged.some((group) => group.rank === rank),
              target:
                mine &&
                this.canChoose() &&
                wild.length > 0 &&
                wild.every((card) => isWild(card) || card[1] === rank) &&
                this.refusalFor([{ rank, cards: wild }]) === null,
              label: this.i18n.t(
                staged.some((group) => group.rank === rank)
                  ? 'game.canasta.meld.staged'
                  : kind === 'natural'
                    ? 'game.canasta.meld.natural'
                    : kind === 'mixed'
                      ? 'game.canasta.meld.mixed'
                      : 'game.canasta.meld.open',
                { name: this.pileName(rank), count: cards.length, wild: wildCount(cards) },
              ),
            };
          });
          return {
            index,
            mine,
            players,
            melds,
            total: side.total,
            redPoints: side.redPoints,
            label: players.map((player) => player.name).join(' + '),
          };
        })
        // Jouw combinaties bovenaan: die moet je kunnen aantikken, ook als het vak scrolt.
        .sort((a, b) => Number(b.mine) - Number(a.mine))
    );
  });

  protected readonly topCard = computed(() => {
    const { top, reachable } = this.table();
    return reachable > 0 ? top : null;
  });

  protected readonly pileText = computed(() => {
    const { reachable, blocked } = this.table();
    return this.i18n.t(blocked ? 'game.canasta.pileBlocked' : 'game.canasta.pileCount', {
      count: reachable,
      blocked,
    });
  });

  protected readonly metaText = computed(() => {
    const state = this.state();
    const side = this.side();
    if (!state) {
      return '';
    }
    const parts = [this.i18n.t('game.canasta.meta', { target: state.settings.target })];
    if (side && !this.opened() && state.phase !== 'over') {
      const points = this.take()?.points ?? valueOf(this.stagedCards());
      parts.push(this.i18n.t('game.canasta.minimum', { points, minimum: side.minimum }));
    }
    if (state.pile.frozen && this.opened()) {
      parts.push(this.i18n.t('game.canasta.frozen'));
    }
    if (state.last) {
      parts.push(this.i18n.t('game.canasta.last'));
    }
    return parts.join(' · ');
  });

  protected readonly message = computed(() => {
    const state = this.state();
    if (this.playback.playing()) {
      return this.announcement();
    }
    if (!state || state.turnSeat === null) {
      return '';
    }
    if (!this.activeSeats().includes(this.mySeatNo())) {
      return this.i18n.t('stage.turnOf', { name: this.nameOf(state.turnSeat) });
    }
    if (state.phase === 'answer') {
      const asking =
        state.players[(state.players.findIndex((p) => p.seat === this.mySeatNo()) + 2) % 4];
      return this.i18n.t('game.canasta.asksYou', { name: this.nameOf(asking.seat) });
    }
    const { refusal } = this.attempt();
    if (refusal && !(this.discardCard() && refusal !== 'wildOnly')) {
      return this.i18n.text(`game.canasta.refused.${refusal}`);
    }
    if (state.phase === 'draw') {
      const take = this.take();
      return this.i18n.t(
        !take
          ? 'game.canasta.turn.draw'
          : take.allowed
            ? 'game.canasta.turn.take'
            : take.enoughPoints
              ? 'game.canasta.refused.keepTwo'
              : 'game.canasta.turn.takeMore',
      );
    }
    if (state.answer !== null) {
      return this.i18n.t(state.answer ? 'game.canasta.answer.yes' : 'game.canasta.answer.no');
    }
    return this.i18n.t(state.redPlayed ? 'game.canasta.turn.red' : 'game.canasta.turn.play');
  });

  protected readonly summaryText = computed(() => {
    const summary = this.summary();
    if (!summary) {
      return '';
    }
    return summary.out === null
      ? this.i18n.t('game.canasta.nobodyOut')
      : this.say('out', summary.out);
  });

  protected choose(key: string, max: number): void {
    this.selection.update((selection) =>
      new Map(selection).set(key, ((selection.get(key) ?? 0) + 1) % (max + 1)),
    );
  }

  /** Legt de gekozen kaarten neer, of klaar als ze samen nog niet genoeg zijn. */
  protected async meld(): Promise<void> {
    await this.lay(this.chosenGroups());
  }

  /** Legt de gekozen kaarten aan bij deze combinatie. */
  protected async addTo(rank: string): Promise<void> {
    await this.lay([{ rank, cards: this.chosen() }]);
  }

  private async lay(groups: readonly MeldGroup[]): Promise<void> {
    if (!this.canChoose() || groups.length === 0) {
      return;
    }
    if (this.isEnough(groups)) {
      await this.send({ type: 'meld', groups: mergeGroups(this.staged(), groups) });
    } else {
      this.staged.update((staged) => mergeGroups(staged, groups));
      this.selection.set(new Map());
      this.keepFocus();
    }
  }

  protected async takePile(): Promise<void> {
    const take = this.take();
    if (take?.allowed) {
      await this.send({ type: 'takePile', cards: take.cards, groups: this.staged() });
    }
  }

  protected async discard(): Promise<void> {
    const card = this.discardCard();
    if (card) {
      await this.send({ type: 'discard', card });
    }
  }

  protected answer(yes: boolean): Promise<void> {
    return this.send({ type: 'answerOut', yes });
  }

  protected proceed(): void {
    this.continueRound?.();
  }

  protected async send(move: unknown): Promise<void> {
    if (!this.myTurn()) {
      return;
    }
    await this.submit()(move);
    this.keepFocus();
  }

  /** Een knop die verdwijnt neemt de focus mee; dan gaat die naar het midden van de tafel. */
  private keepFocus(): void {
    afterNextRender(
      () => {
        if (!document.activeElement || document.activeElement === document.body) {
          this.board()?.nativeElement.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  /** Is dit samen genoeg om nu neer te leggen? Vóór het pakken leg je alleen klaar. */
  private isEnough(groups: readonly MeldGroup[]): boolean {
    if (this.state()?.phase !== 'play') {
      return false;
    }
    const cards = [...this.stagedCards(), ...groups.flatMap((group) => group.cards)];
    return this.opened() || valueOf(cards) >= (this.side()?.minimum ?? 0);
  }

  private mayGoOut(melds: readonly MeldGroup[]): boolean {
    const state = this.state();
    return (
      melds.some((meld) => canastaKind(meld.cards) !== null) &&
      state?.answer !== false &&
      !state?.redPlayed
    );
  }

  private refusalFor(groups: readonly MeldGroup[]): Refusal {
    const state = this.state();
    if (!state) {
      return 'invalid';
    }
    const take = this.take();
    const base = mergeGroups(this.side()?.melds ?? [], this.staged());
    const after = mergeGroups(
      take ? mergeGroups(base, [{ rank: take.rank, cards: take.base }]) : base,
      groups,
    );
    if (groups.some(({ rank }) => !isMeld(rank, after.find((m) => m.rank === rank)?.cards ?? []))) {
      return 'invalid';
    }
    if (state.phase !== 'play') {
      return groups.some(({ rank }) => rank === '3') ? 'blackThrees' : null;
    }
    const rest = without(
      this.handLeft(),
      groups.flatMap((group) => group.cards),
    );
    if (rest.length < 1) {
      return 'keepOne';
    }
    if (rest.length < 2 && !state.redPlayed && !this.mayGoOut(after)) {
      return 'keepTwo';
    }
    if (
      groups.some(({ rank }) => rank === '3') &&
      (rest.length > 1 || state.redPlayed || isRedThree(rest[0]))
    ) {
      return 'blackThrees';
    }
    return null;
  }

  private nameOf(seatNo: number): string {
    return this.seats().find((seat) => seat.seatNo === seatNo)?.name ?? '';
  }

  /** De naam van een stapel of combinatie, bijvoorbeeld "vrouw" of "rode drie". */
  private pileName(key: string): string {
    if (key === 'red' || key === '3' || key === 'X') {
      return this.i18n.t(
        key === 'red'
          ? 'game.canasta.redThree'
          : key === '3'
            ? 'game.canasta.blackThree'
            : 'cards.joker',
      );
    }
    return 'TJQKA'.includes(key) ? this.i18n.text(`cards.rank.${key}`) : key;
  }

  private say(key: string, seat: number, params: Record<string, string | number> = {}): string {
    const suffix = seat === this.mySeatNo() ? '.you' : '';
    return this.i18n.t(`game.canasta.event.${key}${suffix}` as TranslationKey, {
      name: this.nameOf(seat),
      ...params,
    });
  }

  private async playEvent(event: GameEvent): Promise<void> {
    const seat = event['seat'] as number;
    const count = event['count'] as number;
    const tell = (key: string, params: Record<string, string | number> = {}): void =>
      this.announcement.set(this.say(key, seat, params));
    const update = (change: (table: Table) => Partial<Table>): void =>
      this.playback.update((table) => ({ ...table, ...change(table) }));
    const cards = (table: Table, delta: number): readonly PlayerView[] =>
      table.players.map((player) =>
        player.seat === seat ? { ...player, cards: Math.max(player.cards + delta, 0) } : player,
      );
    const sides = (table: Table, change: (side: SideView) => Partial<SideView>) => {
      const index = table.players.find((player) => player.seat === seat)?.side;
      return table.sides.map((side, i) => (i === index ? { ...side, ...change(side) } : side));
    };

    switch (event.type) {
      case 'dealt': {
        const pile = event['pile'] as readonly string[];
        const barrier = Math.max(pile.lastIndexOf('H3'), pile.lastIndexOf('D3'));
        const starter = event['starter'] as number;
        update((table) => ({
          round: event['round'] as number,
          seat: starter,
          stock: 108 - table.players.length * 13 - pile.length,
          top: pile.at(-1) ?? null,
          reachable: pile.length - barrier - 1,
          blocked: barrier + 1,
          barrier: pile[barrier] ?? null,
          players: table.players.map((player) => ({ ...player, cards: 13 })),
          sides: table.sides.map((side) => ({ ...side, melds: [], redThrees: 0, redPoints: 0 })),
        }));
        this.announcement.set(this.say('starts', starter));
        break;
      }
      case 'reshuffled':
        // Alleen rode drieën van deze beurt blijven liggen.
        update((table) => {
          const kept = Math.max(table.blocked + table.reachable - count, 0);
          return {
            // Wat er nog lag wordt ook gepakt en gaat er zo meteen in `drew` af.
            stock: table.stock + count,
            reachable: 0,
            blocked: kept,
            barrier: kept ? table.barrier : null,
          };
        });
        this.announcement.set(this.i18n.t('game.canasta.event.reshuffled'));
        break;
      case 'drew':
        update((table) => ({
          seat,
          stock: Math.max(table.stock - count, 0),
          players: cards(table, count),
        }));
        tell(count === 1 ? 'drewOne' : 'drew', { count });
        break;
      case 'tookPile':
        update((table) => ({ seat, reachable: 0, players: cards(table, count) }));
        tell(count === 1 ? 'tookPileOne' : 'tookPile', { count });
        break;
      case 'melded': {
        const groups = event['groups'] as readonly MeldGroup[];
        update((table) => ({
          seat,
          players: cards(table, -groups.flatMap((group) => group.cards).length),
          sides: sides(table, (side) => ({ melds: mergeGroups(side.melds, groups) })),
        }));
        tell('melded', {
          melds: new Intl.ListFormat(this.i18n.lang()).format(
            groups.map((group) => `${group.cards.length} × ${this.pileName(group.rank)}`),
          ),
        });
        break;
      }
      case 'redThree': {
        const points = event['points'] as number;
        update((table) => ({
          seat,
          players: cards(table, -1),
          blocked: table.blocked + table.reachable + 1,
          reachable: 0,
          barrier: event['card'] as string,
          sides: sides(table, (side) => ({ redPoints: side.redPoints + points })),
        }));
        tell('redThree', { points });
        break;
      }
      case 'discarded': {
        const card = event['card'] as string;
        update((table) => ({
          seat,
          players: cards(table, -1),
          top: card,
          reachable: table.reachable + 1,
        }));
        tell('discarded', { card: cardLabel(this.i18n, card) });
        break;
      }
      case 'turnEnded':
        tell('turnEnded');
        break;
      case 'asked':
        tell('asked');
        break;
      case 'answered':
        tell(event['yes'] ? 'saidYes' : 'saidNo');
        break;
      case 'roundEnded': {
        const summary = event as unknown as Summary;
        update((table) => ({
          sides: table.sides.map((side, i) => ({ ...side, total: summary.scores[i].total })),
        }));
        // Na de laatste ronde blijft de telling vanzelf staan.
        if (this.state()?.phase !== 'over' || this.state()?.round !== summary.round) {
          this.waiting.set(summary);
          await new Promise<void>((resolve) => (this.continueRound = resolve));
          this.waiting.set(null);
          this.continueRound = null;
          this.keepFocus();
        }
        return;
      }
    }
    const you = seat === this.mySeatNo();
    return this.playback.pause((EVENT_MS[event.type] ?? 0) * (you ? 0.6 : 1));
  }
}
