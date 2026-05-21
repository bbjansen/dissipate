import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { HomeFeedStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class FeedStrategy implements Strategy {
  readonly name = 'homeFeed';

  constructor(
    private readonly config: HomeFeedStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  async execute(page: Page, _ctx: StrategyContext): Promise<void> {
    await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5000);

    if (this.config.feed === 'latest') {
      try {
        const latestTab = page.locator('a[href="/home"][role="tab"]').last();
        if (await latestTab.isVisible()) {
          await latestTab.click();
          await page.waitForTimeout(1500);
        }
      } catch {
        // Already on latest or tab not visible
      }
    }

    let scrollCount = 0;
    let lastScrollHeight = 0;
    let idleScrolls = 0;
    const COUNT_CHECK_INTERVAL = 3;

    while (scrollCount < this.config.maxScrolls) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

      scrollCount++;
      const currentScrollHeight = await page.evaluate(() => document.body.scrollHeight);

      if (currentScrollHeight === lastScrollHeight) {
        if (idleScrolls > 0 && idleScrolls % COUNT_CHECK_INTERVAL === 0) {
          const count = await page
            .locator('article[data-testid="tweet"]')
            .count()
            .catch(() => 0);
          if (count > 0) break;
        }
        idleScrolls++;
        if (idleScrolls >= 5) break;
      } else {
        idleScrolls = 0;
      }
      lastScrollHeight = currentScrollHeight;
    }
  }
}
