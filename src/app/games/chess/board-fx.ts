/** Kleine effecten op het bord, buiten de templates om omdat ze steeds opnieuw moeten beginnen. */

/** Wil iemand minder beweging, dan schudt en vliegt er niets. */
export function calm(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Een klap: het bord schudt kort. */
export function shake(board: HTMLElement | null | undefined): void {
  // jsdom kent `animate` niet.
  if (!board || typeof board.animate !== 'function' || calm()) {
    return;
  }
  board.animate(
    [
      { transform: 'none' },
      { transform: 'translate(-5px, 3px) rotate(-0.5deg)' },
      { transform: 'translate(5px, -3px) rotate(0.5deg)' },
      { transform: 'translate(-3px, 1px)' },
      { transform: 'none' },
    ],
    { duration: 260, easing: 'ease-out' },
  );
}
