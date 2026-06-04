import { chromium, type Page } from 'playwright';
import { SessionManager } from './browser/session.js';
import { attachInterceptor } from './browser/interceptor.js';
import {
  parseTweetsFromResponse,
  type RawTweet,
  type GraphQLEndpoint,
} from './parser/tweet.parser.js';
import { mapTweetToObservation } from './pipeline/mapper.js';
import { importHmacKey } from './pipeline/pseudonymizer.js';
import { Uploader } from './pipeline/uploader.js';
import { SearchStrategy } from './strategies/search.strategy.js';
import { TimelineStrategy } from './strategies/timeline.strategy.js';
import { FeedStrategy } from './strategies/feed.strategy.js';
import { ThreadStrategy } from './strategies/thread.strategy.js';
import type { Strategy } from './strategies/strategy.js';
import type { CollectorConfig, ProfileConfig } from './config/config.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { logger } from './logger.js';

export class Deduplicator {
  private readonly seen = new Set<string>();

  isNew(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  get size(): number {
    return this.seen.size;
  }

  clear(): void {
    this.seen.clear();
  }
}

export interface CollectorStats {
  tweetsCollected: number;
  tweetsUploaded: number;
  duplicatesSkipped: number;
  batchesSent: number;
  errors: number;
}

function mergeStats(target: CollectorStats, source: CollectorStats): void {
  target.tweetsCollected += source.tweetsCollected;
  target.tweetsUploaded += source.tweetsUploaded;
  target.duplicatesSkipped += source.duplicatesSkipped;
  target.batchesSent += source.batchesSent;
  target.errors += source.errors;
}

/** Runs collection for a single profile with its own browser instance. */
class ProfileRunner {
  private readonly profileConfig: ProfileConfig;
  private readonly config: CollectorConfig;
  private readonly hmacKey: Buffer;
  private readonly uploader: Uploader;
  private readonly dedup = new Deduplicator();
  private readonly collectorHash: string;
  private static readonly MAX_BUFFER = 1000;
  private pendingTweets: RawTweet[] = [];
  private threadStrategy: ThreadStrategy | null = null;

  readonly stats: CollectorStats = {
    tweetsCollected: 0,
    tweetsUploaded: 0,
    duplicatesSkipped: 0,
    batchesSent: 0,
    errors: 0,
  };

  constructor(profileConfig: ProfileConfig, config: CollectorConfig, hmacKey: Buffer) {
    this.profileConfig = profileConfig;
    this.config = config;
    this.hmacKey = hmacKey;
    this.collectorHash = profileConfig.collectorHash ?? config.api.collectorHash;
    this.uploader = new Uploader({
      baseUrl: config.api.baseUrl,
      collectorHash: this.collectorHash,
      tier: config.api.tier,
      batchSize: 10,
    });
  }

  private buildStrategies(): Strategy[] {
    const strategies: Strategy[] = [];
    const { strategies: s, timing } = this.config;

    if (s.search.enabled) {
      strategies.push(new SearchStrategy(s.search, timing));
    }
    if (s.userTimeline.enabled) {
      strategies.push(new TimelineStrategy(s.userTimeline, timing));
    }
    if (s.homeFeed.enabled) {
      strategies.push(new FeedStrategy(s.homeFeed, timing));
    }
    if (s.threadExpansion.enabled) {
      this.threadStrategy = new ThreadStrategy(s.threadExpansion, timing);
      strategies.push(this.threadStrategy);
    }

    return strategies;
  }

  private handleResponse(responseJson: unknown, endpoint: GraphQLEndpoint): void {
    const tweets = parseTweetsFromResponse(responseJson, endpoint);
    let newCount = 0;

    for (const tweet of tweets) {
      this.stats.tweetsCollected++;

      if (!this.dedup.isNew(tweet.restId)) {
        this.stats.duplicatesSkipped++;
        continue;
      }

      this.pendingTweets.push(tweet);
      newCount++;

      if (this.pendingTweets.length >= ProfileRunner.MAX_BUFFER) {
        const dropped = this.pendingTweets.length - ProfileRunner.MAX_BUFFER + 10;
        this.pendingTweets.splice(0, dropped);
        logger.warn(
          { profile: this.profileConfig.name, dropped },
          'buffer overflow, dropped oldest tweets'
        );
      }

      if (this.threadStrategy && tweet.conversationId && tweet.conversationId !== tweet.restId) {
        this.threadStrategy.enqueue(`https://x.com/i/status/${tweet.conversationId}`);
      }
    }

    if (newCount > 0) {
      logger.info(
        {
          profile: this.profileConfig.name,
          endpoint,
          newCount,
          bufferSize: this.pendingTweets.length,
        },
        'tweets intercepted'
      );
    }

    if (this.pendingTweets.length >= 10) {
      this.flushPending().catch((err) => {
        logger.error({ profile: this.profileConfig.name, err }, 'auto-flush failed');
      });
    }
  }

  private async flushPending(): Promise<void> {
    if (this.pendingTweets.length === 0) return;

    const observations = this.pendingTweets.map((tweet) =>
      mapTweetToObservation(tweet, this.hmacKey, this.config.api.tier)
    );

    this.pendingTweets = [];

    try {
      await this.uploader.upload(observations, this.collectorHash);
      this.stats.tweetsUploaded += observations.length;
      this.stats.batchesSent++;
      logger.info(
        {
          profile: this.profileConfig.name,
          uploaded: observations.length,
          totalUploaded: this.stats.tweetsUploaded,
        },
        'observations uploaded'
      );
    } catch (err) {
      this.stats.errors++;
      logger.error({ profile: this.profileConfig.name, err }, 'upload failed');
    }
  }

  async run(strategyFilter?: string[]): Promise<void> {
    const name = this.profileConfig.name;
    logger.info(
      { profile: name, collectorHash: this.collectorHash.slice(0, 12) },
      'starting collection'
    );

    const allStrategies = this.buildStrategies();
    const strategies = strategyFilter
      ? allStrategies.filter((s) => strategyFilter.includes(s.name))
      : allStrategies;

    if (strategies.length === 0) {
      logger.info({ profile: name }, 'no strategies enabled or matched filter');
      return;
    }

    const sessionManager = new SessionManager();
    const cookies = sessionManager.loadCookies(this.profileConfig.cookies);
    const viewport = sessionManager.randomViewport(1280, 1920);

    const browser = await chromium.launch({ headless: true });

    try {
      const context = await sessionManager.createContext(browser, cookies, viewport);
      const page: Page = await context.newPage();

      const drainInterceptor = attachInterceptor(page, (json, endpoint) =>
        this.handleResponse(json, endpoint)
      );

      for (const strategy of strategies) {
        logger.info({ profile: name, strategy: strategy.name }, 'running strategy');

        const ctx = {
          randomDelay: async (min: number, max: number) => {
            const ms = min + Math.floor(Math.random() * (max - min));
            await new Promise((r) => setTimeout(r, ms));
          },
          onTweetsCollected: (count: number) => {
            logger.debug(
              { profile: name, strategy: strategy.name, tweetsInView: count },
              'tweets in view'
            );
          },
        };

        try {
          await strategy.execute(page, ctx);
        } catch (err) {
          logger.error({ profile: name, strategy: strategy.name, err }, 'strategy failed');
          this.stats.errors++;
        }

        await drainInterceptor();
        await this.flushPending();
      }

      await context.close();
    } finally {
      await browser.close();
    }

    await this.flushPending();
    logger.info(
      {
        profile: name,
        collected: this.stats.tweetsCollected,
        uploaded: this.stats.tweetsUploaded,
        duplicates: this.stats.duplicatesSkipped,
        errors: this.stats.errors,
      },
      'profile collection complete'
    );
  }
}

export class Collector {
  private readonly config: CollectorConfig;
  private hmacKey!: Buffer;

  constructor(config: CollectorConfig) {
    this.config = config;
  }

  /**
   * Load the HMAC key from the HMAC_KEY_ACTIVE environment variable
   * (64 hex chars, 32 bytes). Refuses to start when missing or malformed —
   * the previous on-disk `hmac-key.bin` was burned by being committed to git
   * (audit 2026-05-21 CRITICAL-3) and is no longer accepted.
   */
  private initHmacKey(): void {
    const hex = process.env['HMAC_KEY_ACTIVE'];
    if (!hex || hex.length === 0) {
      throw new Error(
        'HMAC_KEY_ACTIVE env var is required (64 hex chars / 32 bytes). ' +
          'Generate with `openssl rand -hex 32` and set in your secret manager. ' +
          'See docs/security/SECRET-ROTATION-2026-05-21.md.'
      );
    }
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
      throw new Error(`HMAC_KEY_ACTIVE must be 64 hex chars (32 bytes); got length ${hex.length}.`);
    }
    this.hmacKey = importHmacKey(Buffer.from(hex, 'hex'));
    logger.info('loaded HMAC key from HMAC_KEY_ACTIVE env');
  }

  /** Run all profiles in parallel, each with its own browser. */
  async collect(strategyFilter?: string[], _dataDir = 'data'): Promise<CollectorStats> {
    this.initHmacKey();

    const profiles = this.config.profiles;
    logger.info({ profileCount: profiles.length }, 'launching profiles in parallel');

    const runners = profiles.map((p) => new ProfileRunner(p, this.config, this.hmacKey));

    // Run all profiles concurrently
    const results = await Promise.allSettled(runners.map((runner) => runner.run(strategyFilter)));

    // Merge stats and report failures
    const totalStats: CollectorStats = {
      tweetsCollected: 0,
      tweetsUploaded: 0,
      duplicatesSkipped: 0,
      batchesSent: 0,
      errors: 0,
    };

    for (let i = 0; i < results.length; i++) {
      const result = results[i]!;
      const name = profiles[i]!.name;

      if (result.status === 'rejected') {
        logger.error(
          { profile: name, err: (result as PromiseRejectedResult).reason },
          'profile crashed'
        );
        totalStats.errors++;
      } else {
        mergeStats(totalStats, runners[i]!.stats);
      }
    }

    logger.info(
      {
        collected: totalStats.tweetsCollected,
        uploaded: totalStats.tweetsUploaded,
        duplicates: totalStats.duplicatesSkipped,
        errors: totalStats.errors,
      },
      'all profiles complete'
    );

    return totalStats;
  }

  async daemon(dataDir = 'data'): Promise<never> {
    logger.info('starting daemon mode');

    while (true) {
      let stats: CollectorStats;
      try {
        stats = await this.collect(undefined, dataDir);
      } catch (err) {
        logger.error({ err }, 'daemon cycle failed');
        stats = {
          tweetsCollected: 0,
          tweetsUploaded: 0,
          duplicatesSkipped: 0,
          batchesSent: 0,
          errors: 1,
        };
      }

      const healthPath = join(dataDir, this.config.daemon.healthFile);
      const health = {
        lastRun: new Date().toISOString(),
        stats,
        profiles: this.config.profiles.map((p) => p.name),
      };

      try {
        mkdirSync(dirname(healthPath), { recursive: true });
        writeFileSync(healthPath, JSON.stringify(health, null, 2));
      } catch {
        // Non-critical
      }

      const cooldownMs = this.config.timing.cooldownMin * 60_000;
      logger.info({ cooldownMinutes: this.config.timing.cooldownMin }, 'entering cooldown');
      await new Promise((r) => setTimeout(r, cooldownMs));
    }
  }
}
