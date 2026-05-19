import type { Page } from 'playwright';

export interface StrategyContext {
  randomDelay(minMs: number, maxMs: number): Promise<void>;
  onTweetsCollected(count: number): void;
}

export interface Strategy {
  readonly name: string;
  execute(page: Page, ctx: StrategyContext): Promise<void>;
}

export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const ms = minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
  return new Promise((r) => setTimeout(r, ms));
}
