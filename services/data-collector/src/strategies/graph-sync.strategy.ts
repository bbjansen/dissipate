import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class GraphSyncStrategy implements Strategy {
  readonly name = 'graphSync';
  private readonly handle: string;

  constructor(
    handle: string,
    private readonly maxScrolls: number,
    private readonly timing: TimingConfig,
  ) {
    // Strip leading @ if present
    this.handle = handle.startsWith('@') ? handle.slice(1) : handle;
  }

  buildGraphUrls(): string[] {
    return [
      `https://x.com/${this.handle}/followers`,
      `https://x.com/${this.handle}/following`,
    ];
  }

  async execute(page: Page, _ctx: StrategyContext): Promise<void> {
    const urls = this.buildGraphUrls();

    for (const url of urls) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);

      let scrollCount = 0;
      let lastUserCount = 0;
      let idleScrolls = 0;

      while (scrollCount < this.maxScrolls) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

        scrollCount++;

        // User cells in follower/following lists use data-testid="UserCell"
        const currentCount = await page
          .locator('[data-testid="UserCell"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastUserCount) {
          idleScrolls++;
          if (idleScrolls >= 3) break;
        } else {
          idleScrolls = 0;
        }
        lastUserCount = currentCount;
      }

      await randomDelay(this.timing.navigationDelayMs[0], this.timing.navigationDelayMs[1]);
    }
  }
}
