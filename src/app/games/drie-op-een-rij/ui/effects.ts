import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { prefersReducedMotion } from '../../shared/reduced-motion';
import type { GameEvent, GoalKind, Pos } from '../engine';
import { GameTexts } from '../i18n/game-texts';
import type { GameTextKey } from '../i18n/nl';

/** Felle kleur per steensoort (0 rood, 1 blauw, 2 groen, 3 geel, 4 paars, 5 oranje, 6 cyaan). */
const COLORS = ['#ff5a55', '#4d9bff', '#4be06a', '#ffd63a', '#b06bff', '#ff9a3c', '#5be9ff'];
const GOLD = '#ffd65a';
const SPARKS = ['#ffffff', '#ffe27a', '#ff9a3c'];
/** Meer stukjes tegelijk ziet niemand, en een oude telefoon wordt er traag van. */
const MAX_PARTS = 420;

interface Part {
  readonly kind: 'shard' | 'ring' | 'glow' | 'beam' | 'flyer';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly spin: number;
  readonly size: number;
  readonly color: string;
  readonly life: number;
  age: number;
  /** Alleen voor een vlieger: begin, bocht en doel. */
  readonly path?: readonly [number, number, number, number, number, number];
}

interface Label {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly kind: 'points' | 'big' | 'word' | 'level';
  readonly times: string;
  readonly power: number;
}

const GOAL_OF: Readonly<Record<string, GoalKind>> = {
  amulet: 'amulet',
  verborgenSchat: 'schat',
  reiziger: 'reiziger',
  grootBlok: 'grootBlok',
  klimmer: 'klimmer',
};

/**
 * Alles wat er spat, vliegt en knalt boven het bord. Dit is alleen versiering: het luistert naar de
 * gebeurtenissen van de engine, je kunt erdoorheen tikken en schermlezers slaan het over. Bij "minder
 * beweging" gebeurt er niets.
 */
@Component({
  selector: 'dg-dor-effects',
  styleUrl: './effects.scss',
  host: { 'aria-hidden': 'true' },
  template: `
    <canvas #canvas></canvas>
    @for (label of labels(); track label.id) {
      @if (label.kind === 'points' || label.kind === 'big') {
        <p
          class="points"
          [class.points--big]="label.kind === 'big'"
          [style.left.px]="label.x"
          [style.top.px]="label.y"
          (animationend)="drop(label.id)"
        >
          {{ label.text }}
        </p>
      } @else {
        <p
          class="word"
          [class.word--level]="label.kind === 'level'"
          [style.left.px]="label.x"
          [style.top.px]="label.y"
          [style.--power]="label.power"
          (animationend)="drop(label.id)"
        >
          {{ label.text }}
          @if (label.times) {
            <small>{{ label.times }}</small>
          }
        </p>
      }
    }
  `,
})
export class Effects {
  private readonly texts = inject(GameTexts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  readonly events = input.required<readonly GameEvent[]>();
  readonly rows = input.required<number>();
  readonly cols = input.required<number>();

  protected readonly labels = signal<readonly Label[]>([]);

  private nextId = 0;
  private parts: Part[] = [];
  private frame = 0;
  private previous = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  /** Plek van het bord binnen dit vlak, in px. */
  private board = { x: 0, y: 0, cell: 0 };

  constructor() {
    effect(() => {
      const events = this.events();
      if (events.length > 0) {
        untracked(() => this.show(events));
      }
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.timers.forEach(clearTimeout);
    });
  }

  protected drop(id: number): void {
    this.labels.update((list) => list.filter((label) => label.id !== id));
  }

  private show(events: readonly GameEvent[]): void {
    if (prefersReducedMotion() || !this.measure()) {
      return;
    }
    let shake = 0;
    for (const event of events) {
      switch (event.type) {
        case 'Matched': {
          const color = COLORS[event.tileType] ?? GOLD;
          for (const pos of event.cells) this.splash(pos, color, 9);
          const middle = this.middle(event.cells);
          this.ring(middle, color, 1.5);
          this.label(
            middle.x,
            middle.y,
            '+' + event.points,
            event.points >= 100 ? 'big' : 'points',
          );
          if (event.depth > 0) this.combo(event.depth + 1);
          break;
        }
        case 'Hit': {
          const at = this.point(event.at);
          if (event.target === 'bodem') {
            this.splash(event.at, GOLD, 4);
            if (event.left === 0) this.fly(at, 'goud');
          } else {
            this.splash(event.at, '#cfd5e6', 6);
          }
          break;
        }
        case 'ObjectDestroyed':
          this.splash(event.at, '#e8ecf6', 10);
          if (GOAL_OF[event.mech]) this.fly(this.point(event.at), GOAL_OF[event.mech]);
          break;
        case 'Collected':
          this.ring(this.point(event.at), GOLD, 2);
          this.splash(event.at, GOLD, 10);
          if (GOAL_OF[event.mech]) this.fly(this.point(event.at), GOAL_OF[event.mech]);
          break;
        case 'SpecialCreated': {
          const at = this.point(event.at);
          this.glow(at, '#fff3b0', 1.6, 0.5);
          this.ring(at, '#fff', 1.4);
          break;
        }
        case 'SpecialTriggered': {
          const at = this.point(event.at);
          if (event.special === 'kruis') {
            this.beam(at, 0);
            this.beam(at, Math.PI / 2);
            shake = Math.max(shake, 4);
          } else if (event.special === 'ster') {
            this.glow(at, '#e9c8ff', 5, 0.8);
            this.ring(at, '#fff', 5);
            shake = Math.max(shake, 5);
          } else {
            this.glow(at, '#ffb347', 3.4, 0.6);
            this.ring(at, '#ffd27a', 3.2);
            shake = Math.max(shake, 8);
          }
          break;
        }
        case 'Explosion':
          for (const pos of event.cells)
            this.splash(pos, pick(SPARKS), event.cells.length > 20 ? 3 : 5);
          shake = Math.max(shake, 5);
          break;
        case 'HammerUsed': {
          const at = this.point(event.at);
          this.glow(at, '#fff0b8', 3, 0.5);
          this.ring(at, GOLD, 2.6);
          shake = Math.max(shake, 7);
          break;
        }
        case 'GoalProgress':
          if (event.done >= event.target) this.goalDone(event.kind);
          break;
        case 'LevelWon':
          this.finale();
          break;
        default:
          break;
      }
    }
    if (shake > 0) this.shake(shake);
    this.run();
  }

  // ---- Waar ligt het bord ----
  private measure(): boolean {
    const game = this.host.nativeElement.parentElement;
    const board = game?.querySelector('.board')?.getBoundingClientRect();
    if (!board?.width) {
      return false;
    }
    const own = this.host.nativeElement.getBoundingClientRect();
    this.board = {
      x: board.left - own.left,
      y: board.top - own.top,
      cell: board.width / this.cols(),
    };
    return true;
  }

  private point(pos: Pos): { x: number; y: number } {
    const { x, y, cell } = this.board;
    return { x: x + (pos.c + 0.5) * cell, y: y + (pos.r + 0.5) * cell };
  }

  private middle(cells: readonly Pos[]): { x: number; y: number } {
    const sum = cells.reduce((a, p) => ({ r: a.r + p.r, c: a.c + p.c }), { r: 0, c: 0 });
    return this.point({ r: sum.r / cells.length, c: sum.c / cells.length });
  }

  // ---- Bouwstenen ----
  private add(
    part: Partial<Part> & Pick<Part, 'kind' | 'x' | 'y' | 'color' | 'life' | 'size'>,
  ): void {
    if (this.parts.length < MAX_PARTS) {
      this.parts.push({ vx: 0, vy: 0, angle: 0, spin: 0, age: 0, ...part });
    }
  }

  private splash(pos: Pos, color: string, count: number): void {
    const { x, y } = this.point(pos);
    const cell = this.board.cell;
    for (let k = 0; k < count; k++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = cell * (1.5 + Math.random() * 4.5);
      this.add({
        kind: 'shard',
        x: x + Math.cos(angle) * cell * 0.2,
        y: y + Math.sin(angle) * cell * 0.2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - cell * 2.5,
        angle,
        spin: (Math.random() - 0.5) * 16,
        size: cell * (0.1 + Math.random() * 0.16),
        color: k % 4 === 3 ? '#ffffff' : color,
        life: 0.5 + Math.random() * 0.45,
      });
    }
    this.add({ kind: 'glow', x, y, color, size: cell * 0.85, life: 0.32 });
  }

  private ring(at: { x: number; y: number }, color: string, cells: number): void {
    this.add({ kind: 'ring', ...at, color, size: this.board.cell * cells, life: 0.5 });
  }

  private glow(at: { x: number; y: number }, color: string, cells: number, life: number): void {
    this.add({ kind: 'glow', ...at, color, size: this.board.cell * cells, life });
  }

  private beam(at: { x: number; y: number }, angle: number): void {
    this.add({ kind: 'beam', ...at, color: '#fff', size: this.board.cell, life: 0.5, angle });
  }

  /** Een glimmend stukje vliegt met een boog naar zijn doel in de balk. */
  private fly(from: { x: number; y: number }, goal: GoalKind): void {
    const target = this.goalPoint(goal);
    if (!target) {
      return;
    }
    const bend = (Math.random() - 0.5) * this.board.cell * 4;
    const midY = (from.y + target.y) / 2 + this.board.cell;
    this.add({
      kind: 'flyer',
      ...from,
      color: GOLD,
      size: this.board.cell * 0.2,
      life: 0.6 + Math.random() * 0.25,
      path: [from.x, from.y, (from.x + target.x) / 2 + bend, midY, target.x, target.y],
    });
  }

  private goalPoint(goal: GoalKind): { x: number; y: number } | null {
    const game = this.host.nativeElement.parentElement;
    const rect = game?.querySelector(`[data-goal="${goal}"]`)?.getBoundingClientRect();
    if (!rect) {
      return null;
    }
    const own = this.host.nativeElement.getBoundingClientRect();
    return { x: rect.left - own.left + rect.width / 2, y: rect.top - own.top + rect.height / 2 };
  }

  private goalDone(goal: GoalKind): void {
    const at = this.goalPoint(goal);
    if (at) {
      this.ring(at, '#7fffa8', 2);
      this.glow(at, '#7fffa8', 2, 0.6);
    }
  }

  // ---- Woorden ----
  private label(
    x: number,
    y: number,
    text: string,
    kind: Label['kind'],
    times = '',
    power = 0,
  ): void {
    const width = this.host.nativeElement.clientWidth;
    const safe = Math.min(width - 48, Math.max(48, x));
    this.labels.update((list) => [
      ...list.slice(-9),
      {
        id: this.nextId++,
        x: kind === 'level' || kind === 'word' ? x : safe,
        y,
        text,
        kind,
        times,
        power,
      },
    ]);
  }

  private combo(chain: number): void {
    const { x, y, cell } = this.board;
    const word = this.texts.t(`combo.${Math.min(6, chain)}` as GameTextKey);
    // Eén woord tegelijk: het nieuwste telt.
    this.labels.update((list) => list.filter((label) => label.kind !== 'word'));
    this.label(
      x + (cell * this.cols()) / 2,
      y + cell * this.rows() * 0.42,
      word,
      'word',
      '×' + chain,
      Math.min(6, chain),
    );
  }

  /** Level gehaald: vuurwerk over het hele bord. */
  private finale(): void {
    const { x, y, cell } = this.board;
    this.labels.set([]);
    this.label(
      x + (cell * this.cols()) / 2,
      y + cell * this.rows() * 0.42,
      this.texts.t('combo.level'),
      'level',
    );
    for (let k = 0; k < 9; k++) {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        const pos = { r: Math.random() * (this.rows() - 1), c: Math.random() * (this.cols() - 1) };
        const color = pick(COLORS);
        this.splash(pos, color, 16);
        this.ring(this.point(pos), color, 2.5);
        this.run();
      }, k * 130);
      this.timers.add(timer);
    }
  }

  private shake(power: number): void {
    const board = this.host.nativeElement.parentElement?.querySelector<HTMLElement>('.board');
    if (typeof board?.animate !== 'function') {
      return;
    }
    const move = (x: number, y: number, turn: number) => ({
      transform: `translate(${x * power}px, ${y * power}px) rotate(${turn * power * 0.08}deg)`,
    });
    board.animate(
      [
        move(0, 0, 0),
        move(-1, 0.5, -1),
        move(0.9, -0.7, 1),
        move(-0.6, -0.3, -0.6),
        move(0.35, 0.4, 0.3),
        move(0, 0, 0),
      ],
      { duration: 340, easing: 'ease-out' },
    );
  }

  // ---- Tekenen ----
  private run(): void {
    if (this.frame === 0 && this.parts.length > 0) {
      const canvas = this.canvas().nativeElement;
      const ratio = Math.min(2, devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      this.previous = performance.now();
      this.frame = requestAnimationFrame(this.draw);
    }
  }

  private readonly draw = (now: number): void => {
    this.frame = 0;
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) {
      this.parts = [];
      return;
    }
    const dt = Math.min(0.04, Math.max(0, (now - this.previous) / 1000));
    this.previous = now;
    const ratio = canvas.width / Math.max(1, canvas.clientWidth);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    const landed: Part[] = [];
    this.parts = this.parts.filter((part) => {
      part.age += dt;
      if (part.age >= part.life) {
        if (part.kind === 'flyer') landed.push(part);
        return false;
      }
      this.paint(ctx, part, part.age / part.life, dt);
      return true;
    });
    ctx.globalAlpha = 1;
    for (const part of landed) {
      if (part.path) {
        this.add({
          kind: 'ring',
          x: part.path[4],
          y: part.path[5],
          color: GOLD,
          size: 30,
          life: 0.35,
        });
        this.add({
          kind: 'glow',
          x: part.path[4],
          y: part.path[5],
          color: '#fff3b0',
          size: 26,
          life: 0.3,
        });
      }
    }
    if (this.parts.length > 0) {
      this.frame = requestAnimationFrame(this.draw);
    } else {
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    }
  };

  private paint(ctx: CanvasRenderingContext2D, part: Part, t: number, dt: number): void {
    const fade = 1 - t;
    ctx.globalCompositeOperation = part.kind === 'shard' ? 'source-over' : 'lighter';
    ctx.globalAlpha = part.kind === 'shard' ? Math.min(1, fade * 2) : fade;
    switch (part.kind) {
      case 'shard': {
        part.vy += this.board.cell * 16 * dt;
        part.x += part.vx * dt;
        part.y += part.vy * dt;
        part.angle += part.spin * dt;
        const size = part.size * (1 - t * 0.4);
        ctx.save();
        ctx.translate(part.x, part.y);
        ctx.rotate(part.angle);
        ctx.fillStyle = part.color;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.7, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.7, 0);
        ctx.fill();
        ctx.fillStyle = 'rgb(255 255 255 / 0.5)';
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.7, 0);
        ctx.lineTo(0, 0);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'ring': {
        const radius = part.size * (0.25 + 0.75 * (1 - fade ** 3));
        ctx.strokeStyle = part.color;
        ctx.lineWidth = Math.max(1, part.size * 0.14 * fade);
        ctx.beginPath();
        ctx.arc(part.x, part.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'glow':
        this.light(ctx, part.x, part.y, part.size * (0.7 + 0.3 * t), part.color);
        break;
      case 'beam': {
        const length = Math.max(ctx.canvas.width, ctx.canvas.height);
        const width = part.size * 0.75 * fade;
        ctx.save();
        ctx.beginPath();
        ctx.rect(
          this.board.x,
          this.board.y,
          this.board.cell * this.cols(),
          this.board.cell * this.rows(),
        );
        ctx.clip();
        ctx.translate(part.x, part.y);
        ctx.rotate(part.angle);
        const gradient = ctx.createLinearGradient(0, -width / 2, 0, width / 2);
        gradient.addColorStop(0, 'rgb(120 220 255 / 0)');
        gradient.addColorStop(0.5, 'rgb(255 255 255 / 1)');
        gradient.addColorStop(1, 'rgb(120 220 255 / 0)');
        ctx.fillStyle = gradient;
        const reach = length * Math.min(1, t * 4);
        ctx.fillRect(-reach, -width / 2, reach * 2, width);
        ctx.restore();
        break;
      }
      case 'flyer': {
        const path = part.path;
        if (!path) break;
        ctx.globalAlpha = 1;
        // Een staart van steeds kleinere lichtjes.
        for (let k = 5; k >= 0; k--) {
          const s = ease(Math.max(0, t - k * 0.035));
          const x = (1 - s) ** 2 * path[0] + 2 * (1 - s) * s * path[2] + s ** 2 * path[4];
          const y = (1 - s) ** 2 * path[1] + 2 * (1 - s) * s * path[3] + s ** 2 * path[5];
          this.light(
            ctx,
            x,
            y,
            part.size * (k === 0 ? 1.8 : 1.3 - k * 0.18),
            k === 0 ? '#fff3c4' : part.color,
          );
        }
        break;
      }
    }
  }

  private light(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
  ): void {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.1, radius));
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.3, color);
    gradient.addColorStop(1, color + '00');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.1, radius), 0, Math.PI * 2);
    ctx.fill();
  }
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}
