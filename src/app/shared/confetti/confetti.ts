import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { SeasonWardrobe } from '../season/season-art';
import { prefersReducedMotion } from '../../games/shared/reduced-motion';

const COLORS = ['#ffc53d', '#ff6b57', '#4fc3a1', '#6cc5f5', '#d79bf2', '#fbf6ea'];
const PIECES = 130;
const DURATION_MS = 3800;

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  size: number;
  color: string;
  /** Welke tekening uit het thema dit is, of -1 voor een papiertje. */
  art: number;
}

/** Eén regen van confetti over het hele scherm, met dingen uit het thema ertussen. Niets bij "minder beweging"; je kunt erdoorheen tikken. */
@Component({
  selector: 'dg-confetti',
  host: { 'aria-hidden': 'true' },
  styles: `
    canvas {
      position: fixed;
      inset: 0;
      z-index: 90;
      inline-size: 100%;
      block-size: 100%;
      pointer-events: none;
    }
  `,
  template: `<canvas #canvas></canvas>`,
})
export class Confetti {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly wardrobe = inject(SeasonWardrobe);
  private frame = 0;

  constructor() {
    afterNextRender(() => this.start());
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private start(): void {
    const canvas = this.canvas().nativeElement;
    if (prefersReducedMotion() || typeof canvas.getContext !== 'function') {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const width = (canvas.width = innerWidth);
    const height = (canvas.height = innerHeight);
    const art = this.wardrobe.art();
    const shapes = [...new Set(art ? (this.wardrobe.look()?.garland ?? []) : [])].map((name) =>
      art![name].map(([color, path, line]) => ({ color, line, path: new Path2D(path) })),
    );
    // Twee kanonnen onderin, schuin naar het midden.
    const pieces: Piece[] = Array.from({ length: PIECES }, (_, index) => {
      const left = index % 2 === 0;
      const power = 0.55 + Math.random() * 0.6;
      return {
        x: left ? -10 : width + 10,
        y: height * 0.8,
        vx: (left ? 1 : -1) * (0.15 + Math.random() * 0.75) * width * 0.9 * power,
        vy: -height * 1.25 * power,
        spin: (Math.random() - 0.5) * 14,
        angle: Math.random() * Math.PI,
        size: 7 + Math.random() * 7,
        color: COLORS[index % COLORS.length],
        art: shapes.length && index % 4 === 0 ? (index / 4) % shapes.length : -1,
      };
    });

    const began = performance.now();
    let previous = began;
    const draw = (now: number): void => {
      const dt = Math.min(0.04, (now - previous) / 1000);
      previous = now;
      const age = now - began;
      ctx.clearRect(0, 0, width, height);
      if (age > DURATION_MS) {
        return;
      }
      ctx.globalAlpha = Math.min(1, (DURATION_MS - age) / 700);
      for (const piece of pieces) {
        piece.vy += height * 1.35 * dt;
        piece.vx *= 1 - 0.9 * dt;
        piece.vy *= 1 - 0.6 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.angle += piece.spin * dt;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.angle);
        if (piece.art >= 0) {
          const scale = (piece.size * 2.2) / 32;
          ctx.rotate(-piece.angle + Math.sin(piece.angle) * 0.6);
          ctx.scale(scale, scale);
          ctx.translate(-16, -16);
          ctx.lineCap = ctx.lineJoin = 'round';
          for (const { color, line, path } of shapes[piece.art]) {
            if (line) {
              ctx.strokeStyle = color;
              ctx.lineWidth = line;
              ctx.stroke(path);
            } else {
              ctx.fillStyle = color;
              ctx.fill(path);
            }
          }
          ctx.restore();
          continue;
        }
        // De breedte wisselt mee, zodat het papiertje lijkt te dwarrelen.
        ctx.scale(Math.cos(piece.angle * 1.7), 1);
        ctx.fillStyle = piece.color;
        ctx.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size * 0.66);
        ctx.restore();
      }
      this.frame = requestAnimationFrame(draw);
    };
    this.frame = requestAnimationFrame(draw);
  }
}
