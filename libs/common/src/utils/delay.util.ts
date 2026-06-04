/**
 * Promise-based `setTimeout`. Replaces the per-class private `delay`
 * helpers that scheduled-sync orchestrators used to define inline
 * (tweet-sync, graph-scanner, …).
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
