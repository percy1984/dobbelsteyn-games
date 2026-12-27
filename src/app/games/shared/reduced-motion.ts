/** Wil de gebruiker minder beweging? Dan slaan we vluchten van kaarten en stenen over. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
