import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { UserTimelineStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class TimelineStrategy implements Strategy {
  readonly name = 'userTimeline';

  constructor(
    private readonly config: UserTimelineStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  buildTimelineUrls(): string[] {
    return this.config.handles.map((handle) => {
      const suffix = this.config.includeReplies ? '/with_replies' : '';
      return `https://x.com/${handle}${suffix}`;
    });
  }

  async execute(page: Page, _ctx: StrategyContext): Promise<void> {
    const urls = this.buildTimelineUrls();

    for (const url of urls) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);

      let scrollCount = 0;
      let lastTweetCount = 0;
      let idleScrolls = 0;

      while (scrollCount < this.config.maxScrolls) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

        scrollCount++;
        const currentCount = await page
          .locator('article[data-testid="tweet"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastTweetCount) {
          idleScrolls++;
          if (idleScrolls >= 3) break;
        } else {
          idleScrolls = 0;
        }
        lastTweetCount = currentCount;
      }

      await randomDelay(this.timing.navigationDelayMs[0], this.timing.navigationDelayMs[1]);
    }
  }
}
