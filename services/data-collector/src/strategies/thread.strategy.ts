import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { ThreadExpansionStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class ThreadStrategy implements Strategy {
  readonly name = 'threadExpansion';
  private readonly pendingUrls: string[] = [];

  constructor(
    private readonly config: ThreadExpansionStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  enqueue(url: string): void {
    if (this.pendingUrls.length < 1000) {
      this.pendingUrls.push(url);
    }
  }

  get pendingCount(): number {
    return this.pendingUrls.length;
  }

  async execute(page: Page, _ctx: StrategyContext): Promise<void> {
    let expanded = 0;

    while (this.pendingUrls.length > 0 && expanded < this.config.maxDepth) {
      const url = this.pendingUrls.shift()!;

      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);

      let scrollCount = 0;
      let idleScrolls = 0;
      let lastCount = 0;

      while (scrollCount < 10) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

        scrollCount++;
        const currentCount = await page
          .locator('article[data-testid="tweet"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastCount) {
          idleScrolls++;
          if (idleScrolls >= 2) break;
        } else {
          idleScrolls = 0;
        }
        lastCount = currentCount;
      }

      expanded++;
      await randomDelay(this.timing.navigationDelayMs[0], this.timing.navigationDelayMs[1]);
    }
  }
}
