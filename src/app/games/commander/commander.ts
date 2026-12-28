import {
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { GameEvent, GameResult, SeatView } from '../../core/lobby/lobby.models';
import { I18n } from '../../core/i18n/i18n';
import { Modal } from '../../shared/modal/modal';
import { CardDetailCard, CommanderCardDetail } from './card-detail';
import { CommanderApi } from './commander-api';
import { AskAnswer, CommanderAsk } from './commander-ask';
import { CommanderCard } from './commander-card';
import { CommanderPlayer, ZoneName } from './commander-player';
import { askText, buttonText, isPriority, phaseText, promptText } from './commander-text';
import {
  Ask,
  CardInfo,
  CardState,
  CommanderView,
  DeckInfo,
  PlayerState,
  StackItem,
  infoOf,
  isEquipment,
} from './commander-view';
import { CommanderDeckPicker } from './deck-picker';

const STATUS_MS = 10_000;
/** Kleuren van mana op de plek waar de spelcomputer ze verwacht: 1, 2, 4, enzovoort. */
const MANA = ['W', 'U', 'B', 'R', 'G', 'C'];

/**
 * Commander: eerst een deck kiezen, daarna spelen aan een tafel die de spelcomputer beheert. Dit scherm
 * tekent de stand en stuurt door wat je aanklikt; de regels zitten in de spelcomputer.
 */
@Component({
  imports: [
    CommanderAsk,
    CommanderCard,
    CommanderCardDetail,
    CommanderDeckPicker,
    CommanderPlayer,
    Modal,
  ],
  selector: 'dg-commander',
  styleUrl: './commander.scss',
  templateUrl: './commander.html',
})
export class Commander {
  protected readonly i18n = inject(I18n);
  private readonly api = inject(CommanderApi);
  private readonly doc = inject(DOCUMENT);

  readonly view = input<CommanderView>();
  readonly seats = input<readonly SeatView[]>([]);
  readonly mySeatNo = input(-1);
  readonly activeSeats = input<readonly number[]>([]);
  readonly result = input<GameResult | null>(null);
  readonly events = input<readonly GameEvent[]>([]);
  readonly disabled = input(false);
  readonly submit = input<(move: unknown) => Promise<void>>(() => Promise.resolve());

  protected readonly decks = signal<readonly DeckInfo[]>([]);
  /** Null zolang we het niet weten. */
  protected readonly online = signal<boolean | null>(null);
  /** Aantikken laat kaarten zien in plaats van ermee te spelen. */
  protected readonly looking = signal(false);
  protected readonly detail = signal<CardDetailCard | null>(null);
  protected readonly preview = signal<CardDetailCard | null>(null);
  protected readonly dialog = signal<'menu' | 'log' | 'concede' | null>(null);
  protected readonly zone = signal<{ readonly seat: number; readonly name: ZoneName } | null>(null);

  protected readonly table = computed(() => this.view()?.table ?? null);
  protected readonly defs = computed<readonly CardInfo[]>(() => this.table()?.defs ?? []);
  protected readonly me = computed(() =>
    this.table()?.players.find((player) => player.seat === this.table()?.me),
  );
  /** De anderen, te beginnen bij wie na jou aan de beurt is. */
  protected readonly others = computed(() => {
    const table = this.table();
    if (!table) {
      return [];
    }
    const at = table.players.findIndex((player) => player.seat === table.me);
    return [...table.players.slice(at + 1), ...table.players.slice(0, at)];
  });
  private readonly turnOf = computed(() => this.table()?.active);
  private readonly pickedOpponent = linkedSignal<number | undefined, number | undefined>({
    source: this.turnOf,
    computation: (active, previous) =>
      active !== undefined && active !== this.table()?.me ? active : previous?.value,
  });
  /** Op een smal scherm staat er een tegenstander tegelijk; hij volgt wie er aan de beurt is. */
  protected readonly shown = computed(
    () =>
      this.others().find((player) => player.seat === this.pickedOpponent())?.seat ??
      (this.others().find((player) => !player.lost) ?? this.others()[0])?.seat,
  );
  protected readonly waitingFor = computed(() => {
    const chosen = this.view()?.chosen ?? [];
    return new Intl.ListFormat(this.i18n.lang()).format(
      this.seats()
        .filter((seat) => !chosen.includes(seat.seatNo))
        .map((seat) => seat.name),
    );
  });
  protected readonly myDeck = computed(() => {
    const deck = this.decks().find(({ id }) => id === this.view()?.myDeck);
    return deck ? deck.chiefs.join(' + ') : this.i18n.t('game.commander.decks.random.name');
  });
  protected readonly turnText = computed(() => {
    const table = this.table();
    if (!table) {
      return '';
    }
    const name = table.players.find((player) => player.seat === table.active)?.name ?? '';
    return [
      this.i18n.t('game.commander.turn', { turn: table.turn }),
      table.active === table.me ? this.i18n.t('game.commander.turn.you') : name,
      phaseText(this.i18n, table.phase),
    ]
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly prompt = computed(() => {
    const table = this.table();
    if (!table || this.result()) {
      return '';
    }
    return table.ask ? this.i18n.t('game.commander.prompt.ask') : promptText(this.i18n, table);
  });
  /**
   * Kaarten die je mag aanwijzen op een plek die niet open op tafel ligt: je deck, een kerkhof of de verbannen
   * kaarten. Die komen als vraag in beeld; anders moet je maar net weten waar je ze vindt.
   */
  protected readonly search = computed<Ask | null>(() => {
    const table = this.table();
    if (!table?.input.mine || table.ask || isPriority(table)) {
      return null;
    }
    const open = [...table.hand, ...table.players.flatMap((p) => [...p.battlefield, ...p.command])];
    const hidden = table.elsewhere ?? [];
    if (
      hidden.length === 0 &&
      (open.some((card) => card.sel) || table.players.some((player) => player.sel))
    ) {
      return null;
    }
    const kinds = new Set<number | undefined>();
    const piles = table.players.flatMap((player) => [
      // Twintig dezelfde landen in je deck zijn samen een keuze.
      ...(player.seen ?? []).filter((card) => {
        const known = kinds.has(card.def);
        if (card.sel && !card.chosen) {
          kinds.add(card.def);
        }
        return !known;
      }),
      ...player.graveyard,
      ...player.exile,
      ...(player.shown ?? []),
    ]);
    const options = [...piles, ...hidden]
      .filter((card) => card.sel && !card.chosen)
      .map((card) => ({ card, text: infoOf(card, table.defs)?.name ?? '' }));
    return options.length > 0
      ? {
          id: -table.input.step,
          kind: 'one',
          title: promptText(this.i18n, table),
          min: 1,
          max: 1,
          options,
        }
      : null;
  });
  /** Kaarten die een ander laat zien; verder is er niets te kiezen. */
  protected readonly revealed = computed<Ask | null>(() => {
    const table = this.table();
    const cards = table?.revealed ?? [];
    return table?.input.mine && !table.ask && table.input.kind === 'InputConfirm' && cards.length
      ? {
          id: -table.input.step,
          kind: 'reveal',
          title: table.input.text,
          options: cards.map((card) => ({ card, text: infoOf(card, table.defs)?.name ?? '' })),
        }
      : null;
  });
  private readonly paying = computed(() => {
    const table = this.table();
    return !!table?.input.mine && !table.ask && table.input.kind.startsWith('InputPayMana');
  });
  /** Mana die je al hebt en waarmee je nu kunt betalen. */
  protected readonly pool = computed(() =>
    this.paying()
      ? Object.entries(this.me()?.mana ?? {}).map(([color, count]) => ({
          id: 2 ** MANA.indexOf(color),
          text: this.i18n.t('game.commander.pool', {
            count,
            color: this.i18n
              .t(`game.commander.color.${color === 'C' ? 'none' : (color as 'W')}`)
              .toLowerCase(),
          }),
        }))
      : [],
  );
  protected readonly canPayLife = computed(() => this.paying() && !!this.me()?.sel);
  protected readonly okText = computed(() => {
    const table = this.table();
    return table?.input.ok ? buttonText(this.i18n, table, 'ok') : '';
  });
  protected readonly cancelText = computed(() => {
    const table = this.table();
    return table?.input.cancel ? buttonText(this.i18n, table, 'cancel') : '';
  });
  /** Wie wat aanvalt, in woorden. */
  protected readonly fights = computed(() => {
    const table = this.table();
    if (!table) {
      return [];
    }
    const cards = new Map(
      table.players.flatMap((player) => player.battlefield).map((card) => [card.id, card]),
    );
    const name = (id: number | undefined): string =>
      infoOf(cards.get(id ?? -1), table.defs)?.name ?? '?';
    return table.combat.map(({ id, seat, card, blockers }) => {
      const target = table.players.find((player) => player.seat === seat)?.name ?? name(card);
      const text = this.i18n.t('game.commander.fight', { card: name(id), target });
      return blockers.length > 0
        ? `${text} ${this.i18n.t('game.commander.fight.blocked', { cards: blockers.map(name).join(', ') })}`
        : text;
    });
  });
  protected readonly zoneView = computed(() => {
    const zone = this.zone();
    const player = this.table()?.players.find(({ seat }) => seat === zone?.seat);
    const cards = zone && player ? (player[zone.name] ?? []) : [];
    return zone && player && cards.length > 0
      ? {
          title: `${player.name}: ${this.i18n.t(`game.commander.zone.${zone.name}`, { count: cards.length })}`,
          // De bovenste (nieuwste) eerst.
          cards: [...cards].reverse(),
        }
      : null;
  });
  protected readonly log = computed(() => [...(this.table()?.log ?? [])].reverse());
  protected readonly canUse = computed(() => {
    const id = this.detail()?.card.id;
    const now = this.allCards().find((card) => card.id === id);
    return !!(now?.act || now?.sel) && !!this.table()?.input.mine;
  });
  /**
   * De spelcomputer schat vooraf wat je kunt betalen, en zit er met bijzondere manabronnen weleens naast.
   * Een kaart uit je hand of je commander mag je daarom altijd proberen; lukt betalen niet, dan annuleer je.
   */
  protected readonly canTry = computed(() => {
    const table = this.table();
    const id = this.detail()?.card.id;
    return (
      !this.canUse() &&
      !this.result() &&
      !!table?.input.mine &&
      !table.ask &&
      isPriority(table) &&
      [
        ...table.hand,
        ...(this.me()?.command ?? []),
        ...(this.me()?.battlefield ?? []).filter((card) => isEquipment(infoOf(card, table.defs))),
      ].some((card) => card.id === id)
    );
  });
  /** De getoonde kaart is een uitrusting op tafel; gebruiken betekent dan: aan een wezen geven. */
  protected readonly canEquip = computed(() => {
    const shown = this.detail();
    return (
      isEquipment(shown?.info ?? null) &&
      !!this.me()?.battlefield.some((card) => card.id === shown?.card.id)
    );
  });
  private readonly allCards = computed<readonly CardState[]>(() => {
    const table = this.table();
    return table
      ? [
          ...table.hand,
          ...table.players.flatMap((player) => [
            ...player.battlefield,
            ...player.command,
            ...player.graveyard,
            ...player.exile,
            ...(player.seen ?? []),
            ...(player.shown ?? []),
          ]),
        ]
      : [];
  });

  constructor() {
    void this.loadDecks();
    const timer = setInterval(() => void this.checkOnline(), STATUS_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected chooseDeck(deck: number): void {
    this.send({ type: 'deck', deck });
  }

  protected answer(answer: AskAnswer): void {
    this.send({ type: 'act', ...answer });
  }

  protected found(answer: AskAnswer): void {
    const card = this.search()?.options?.[answer.pick?.[0] ?? -1]?.card;
    if (card) {
      this.use(card);
    }
  }

  /** Een knop of een aangetikte kaart. Het stapnummer voorkomt dat een late klik voor iets anders geldt. */
  protected act(what: string, extra: Record<string, unknown> = {}): void {
    this.send({ type: 'act', do: what, step: this.table()?.input.step ?? 0, ...extra });
  }

  protected menu(what: string, extra: Record<string, unknown> = {}): void {
    this.dialog.set(null);
    this.act(what, extra);
  }

  protected tapCard(card: CardState): void {
    const table = this.table();
    if (!table) {
      return;
    }
    if (this.looking() || this.result() || !table.input.mine || !(card.sel || card.act)) {
      this.inspect(card);
      return;
    }
    // Een kaart spelen gaat op een aanraakscherm via het bekijken, zodat je hem eerst kunt lezen.
    if (card.sel || !isPriority(table) || this.canHover()) {
      this.use(card);
    } else {
      this.inspect(card);
    }
  }

  protected use(card: CardState): void {
    this.detail.set(null);
    this.zone.set(null);
    this.act('card', { id: card.id });
  }

  protected tapPlayer(player: PlayerState): void {
    this.showOpponent(player);
    if (player.sel && this.table()?.input.mine) {
      this.act('player', { id: player.seat });
    }
  }

  protected showOpponent(player: PlayerState): void {
    if (player.seat !== this.table()?.me) {
      this.pickedOpponent.set(player.seat);
    }
  }

  protected tapStack(item: StackItem): void {
    if (item.sel && !this.looking()) {
      this.act('stack', { id: item.id });
    } else if (item.card) {
      this.inspect(item.card);
    }
  }

  protected inspect(card: CardState): void {
    const info = infoOf(card, this.defs());
    if (info) {
      this.zone.set(null);
      this.detail.set({ card, info });
    }
  }

  protected see(card: CardState): void {
    const info = infoOf(card, this.defs());
    if (info) {
      this.preview.set({ card, info });
    }
  }

  protected info(card: CardState | undefined): CardInfo | null {
    return infoOf(card, this.defs());
  }

  protected noteText(note: string): string {
    return askText(this.i18n, note);
  }

  /** Waar een kaart op tafel aan vastzit, wat hij draagt, of hoe je een losse uitrusting vastmaakt. */
  protected tieText(shown: CardState): string {
    const table = this.table();
    const cards = table?.players.flatMap((player) => player.battlefield) ?? [];
    const card = cards.find(({ id }) => id === shown.id);
    if (!card) {
      return '';
    }
    const name = (one: CardState | undefined): string => this.info(one)?.name ?? '?';
    const lines: string[] = [];
    if (card.on !== undefined) {
      const host = cards.find(({ id }) => id === card.on);
      lines.push(this.i18n.t('game.commander.tie.on', { card: name(host) }));
    } else if (isEquipment(this.info(card))) {
      lines.push(this.i18n.t('game.commander.tie.loose'));
    }
    const worn = cards.filter(({ on }) => on === card.id);
    if (worn.length > 0) {
      lines.push(this.i18n.t('game.commander.tie.wears', { cards: worn.map(name).join(', ') }));
    }
    return lines.join(' ');
  }

  protected nameOf(seat: number | undefined): string {
    return this.table()?.players.find((player) => player.seat === seat)?.name ?? '';
  }

  private canHover(): boolean {
    return (
      this.doc.defaultView?.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false
    );
  }

  private send(move: unknown): void {
    if (!this.disabled()) {
      void this.submit()(move);
    }
  }

  private async loadDecks(): Promise<void> {
    try {
      const { online, decks } = await this.api.decks();
      this.online.set(online);
      this.decks.set(decks);
    } catch {
      // De volgende controle probeert het opnieuw.
    }
  }

  private async checkOnline(): Promise<void> {
    if (this.doc.hidden || this.result()) {
      return;
    }
    if (this.decks().length === 0) {
      return this.loadDecks();
    }
    try {
      this.online.set(await this.api.online());
    } catch {
      // Geen verbinding met de site; dat meldt de lobbypagina al.
    }
  }
}
