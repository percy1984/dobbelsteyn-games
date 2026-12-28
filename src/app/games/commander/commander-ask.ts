import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CommanderCard } from './commander-card';
import { askText } from './commander-text';
import { Ask, CardInfo, CardState, infoOf } from './commander-view';

/** Het antwoord op een vraag, zoals de server het verwacht. */
export interface AskAnswer {
  readonly ask: number;
  readonly pick?: readonly number[];
  readonly number?: number;
  readonly yes?: boolean;
  readonly amounts?: readonly number[];
}

/** Een vraag van het spel: kies kaarten, een getal, ja of nee, of verdeel iets. */
@Component({
  imports: [CommanderCard],
  selector: 'dg-commander-ask',
  styleUrl: './commander-ask.scss',
  template: `
    <section #panel class="ask" role="dialog" aria-labelledby="cmd-ask-title" tabindex="-1">
      <header>
        <h2 id="cmd-ask-title">{{ title() }}</h2>
        <button
          type="button"
          class="small"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          {{ i18n.t(open() ? 'game.commander.ask.table' : 'game.commander.ask.back') }}
        </button>
      </header>
      @if (open()) {
        <div class="body" role="group" tabindex="0" aria-labelledby="cmd-ask-title">
          @if (ask().text; as text) {
            <p class="rules">{{ translate(text) }}</p>
          }
          @if (about(); as card) {
            <button type="button" class="small" (click)="inspect.emit(card)">
              {{ i18n.t('game.commander.ask.about', { card: name(card) }) }}
            </button>
          }
          @switch (ask().kind) {
            @case ('number') {
              <div class="stepper">
                <button
                  type="button"
                  [disabled]="number() <= min()"
                  [attr.aria-label]="i18n.t('game.commander.less')"
                  (click)="number.set(number() - 1)"
                >
                  &minus;
                </button>
                <output>{{ number() }}</output>
                <button
                  type="button"
                  [disabled]="number() >= max()"
                  [attr.aria-label]="i18n.t('game.commander.more')"
                  (click)="number.set(number() + 1)"
                >
                  +
                </button>
              </div>
            }
            @case ('amounts') {
              <p role="status">{{ i18n.t('game.commander.ask.left', { count: left() }) }}</p>
              <ul class="amounts">
                @for (option of options(); track $index) {
                  <li>
                    <span>{{ option.text }}</span>
                    <span class="stepper">
                      <button
                        type="button"
                        [disabled]="amounts()[$index] <= 0"
                        [attr.aria-label]="i18n.t('game.commander.less') + ': ' + option.text"
                        (click)="add($index, -1)"
                      >
                        &minus;
                      </button>
                      <output>{{ amounts()[$index] }}</output>
                      <button
                        type="button"
                        [disabled]="left() <= 0 || amounts()[$index] >= (option.max ?? 9999)"
                        [attr.aria-label]="i18n.t('game.commander.more') + ': ' + option.text"
                        (click)="add($index, 1)"
                      >
                        +
                      </button>
                    </span>
                  </li>
                }
              </ul>
            }
            @default {
              @if (hint()) {
                <p role="status">{{ hint() }}</p>
              }
              <div class="options" [class.options--cards]="cards()">
                @for (option of options(); track $index) {
                  @if (cards() && option.card; as card) {
                    <dg-commander-card
                      [card]="card"
                      [info]="info(card)"
                      [picked]="picked().includes($index)"
                      [pressable]="ask().kind !== 'reveal'"
                      [order]="ask().kind === 'order' ? picked().indexOf($index) + 1 : 0"
                      (tapped)="tapCard($index, card)"
                      (seen)="seen.emit($event)"
                    />
                  } @else {
                    <button
                      type="button"
                      class="option"
                      [class.option--picked]="picked().includes($index)"
                      [attr.aria-pressed]="direct() ? null : picked().includes($index)"
                      [disabled]="disabled()"
                      (click)="tap($index)"
                    >
                      @if (ask().kind === 'order' && picked().includes($index)) {
                        {{ picked().indexOf($index) + 1 }}.
                      }
                      {{ translate(option.text) }}
                    </button>
                  }
                }
              </div>
            }
          }
        </div>
        <footer>
          @if (ask().kind === 'confirm') {
            <button
              type="button"
              class="button"
              [disabled]="disabled()"
              (click)="send({ yes: true })"
            >
              {{ yes() }}
            </button>
            <button
              type="button"
              class="button button--secondary"
              [disabled]="disabled()"
              (click)="send({ yes: false })"
            >
              {{ no() }}
            </button>
          } @else {
            @if (!direct()) {
              <button
                type="button"
                class="button"
                [disabled]="disabled() || !ready()"
                (click)="confirm()"
              >
                {{ i18n.t('game.commander.ask.ok') }}
              </button>
            }
            @if (optional()) {
              <button
                type="button"
                class="button button--secondary"
                [disabled]="disabled()"
                (click)="send({ pick: [] })"
              >
                {{ i18n.t('game.commander.ask.none') }}
              </button>
            }
            @if (cards()) {
              <button
                type="button"
                class="small"
                [attr.aria-pressed]="looking()"
                (click)="looking.set(!looking())"
              >
                {{ i18n.t('game.commander.look') }}
              </button>
            }
          }
        </footer>
      }
    </section>
  `,
})
export class CommanderAsk {
  protected readonly i18n = inject(I18n);

  readonly ask = input.required<Ask>();
  readonly defs = input.required<readonly CardInfo[]>();
  readonly disabled = input(false);
  readonly answered = output<AskAnswer>();
  /** Laat deze kaart groot zien. */
  readonly inspect = output<CardState>();
  readonly seen = output<CardState>();

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  /** Elke nieuwe stand brengt de vraag opnieuw mee; alleen een ander nummer is een andere vraag. */
  private readonly id = computed(() => this.ask().id);

  protected readonly open = linkedSignal({ source: this.id, computation: () => true });
  protected readonly looking = linkedSignal({ source: this.id, computation: () => false });
  protected readonly picked = linkedSignal<number, readonly number[]>({
    source: this.id,
    computation: () => [],
  });
  protected readonly number = linkedSignal({ source: this.id, computation: () => this.min() });
  protected readonly amounts = linkedSignal<number, readonly number[]>({
    source: this.id,
    computation: () => this.fairShare(),
  });

  protected readonly options = computed(() => this.ask().options ?? []);
  protected readonly min = computed(() => this.ask().min ?? 0);
  protected readonly max = computed(() => this.ask().max ?? 0);
  protected readonly cards = computed(
    () =>
      this.options().length > 0 &&
      this.options().every(
        (option) => option.card?.def !== undefined && option.text === this.name(option.card),
      ),
  );
  /** Een keuze uit teksten: aantikken is meteen het antwoord. */
  protected readonly direct = computed(() => this.ask().kind === 'one' && !this.cards());
  protected readonly optional = computed(
    () => ['one', 'many'].includes(this.ask().kind) && this.min() === 0,
  );
  protected readonly left = computed(
    () => (this.ask().total ?? 0) - this.amounts().reduce((sum, n) => sum + n, 0),
  );
  protected readonly ready = computed(() => {
    switch (this.ask().kind) {
      case 'amounts':
        return this.left() === 0;
      case 'one':
        return this.picked().length === 1;
      case 'many':
        return this.picked().length >= Math.max(1, this.min());
      default:
        return true;
    }
  });
  protected readonly title = computed(
    () =>
      askText(this.i18n, this.ask().title) ||
      (this.ask().about
        ? this.i18n.t('game.commander.ask.what', { card: this.name(this.ask().about) })
        : this.i18n.t('game.commander.ask.choose')),
  );
  protected readonly about = computed(() => {
    const card = this.ask().about;
    return card?.def === undefined ? null : card;
  });
  protected readonly hint = computed(() => {
    const { kind } = this.ask();
    if (kind === 'order') {
      return this.i18n.t('game.commander.ask.order');
    }
    if (kind !== 'many') {
      return '';
    }
    return this.min() === this.max()
      ? this.i18n.t('game.commander.ask.exact', { count: this.max(), n: this.picked().length })
      : this.i18n.t('game.commander.ask.range', {
          min: this.min(),
          max: this.max(),
          n: this.picked().length,
        });
  });
  protected readonly yes = computed(() => this.word(this.ask().yes, 'game.commander.yes'));
  protected readonly no = computed(() => this.word(this.ask().no, 'game.commander.no'));

  constructor() {
    // Een nieuwe vraag krijgt de focus, zodat hij wordt voorgelezen en meteen te bedienen is.
    effect(() => {
      this.id();
      this.panel().nativeElement.focus({ preventScroll: true });
    });
  }

  protected info(card: CardState): CardInfo | null {
    return infoOf(card, this.defs());
  }

  protected name(card: CardState | undefined): string {
    return infoOf(card, this.defs())?.name ?? '';
  }

  protected translate(text: string): string {
    return askText(this.i18n, text);
  }

  protected tapCard(index: number, card: CardState): void {
    if (this.looking() || this.ask().kind === 'reveal') {
      this.inspect.emit(card);
    } else {
      this.tap(index);
    }
  }

  protected tap(index: number): void {
    if (this.direct()) {
      this.send({ pick: [index] });
      return;
    }
    this.picked.update((picked) => {
      if (picked.includes(index)) {
        return picked.filter((i) => i !== index);
      }
      if (this.ask().kind === 'one') {
        return [index];
      }
      return this.ask().kind === 'order' || picked.length < this.max()
        ? [...picked, index]
        : picked;
    });
  }

  protected add(index: number, by: number): void {
    this.amounts.update((amounts) => amounts.map((n, i) => (i === index ? n + by : n)));
  }

  protected confirm(): void {
    switch (this.ask().kind) {
      case 'number':
        this.send({ number: this.number() });
        break;
      case 'amounts':
        this.send({ amounts: this.amounts() });
        break;
      default:
        this.send({ pick: this.picked() });
    }
  }

  protected send(answer: Omit<AskAnswer, 'ask'>): void {
    if (!this.disabled()) {
      this.answered.emit({ ask: this.ask().id, ...answer });
    }
  }

  private word(text: string | undefined, key: 'game.commander.yes' | 'game.commander.no'): string {
    return !text || text === 'Yes' || text === 'No' ? this.i18n.t(key) : text;
  }

  /** Voorstel voor het verdelen: iedereen zijn dodelijke schade, op volgorde; de rest naar de laatste. */
  private fairShare(): readonly number[] {
    let left = this.ask().total ?? 0;
    const options = this.options();
    const share = options.map((option) => {
      const n = Math.min(left, option.lethal ?? option.max ?? 0);
      left -= n;
      return n;
    });
    const last = share.length - 1;
    if (left > 0 && last >= 0) {
      share[last] = Math.min(share[last] + left, options[last].max ?? Infinity);
    }
    return share;
  }
}
