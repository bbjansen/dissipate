import { chromium, type Page } from 'playwright';
import { SessionManager } from './browser/session.js';
import { attachInterceptor } from './browser/interceptor.js';
import { parseTweetsFromResponse, type RawTweet, type GraphQLEndpoint } from './parser/tweet.parser.js';
import { mapTweetToObservation } from './pipeline/mapper.js';
import { generateHmacKey, importHmacKey } from './pipeline/pseudonymizer.js';
import { Uploader } from './pipeline/uploader.js';
import { SearchStrategy } from './strategies/search.strategy.js';
import { TimelineStrategy } from './strategies/timeline.strategy.js';
import { FeedStrategy } from './strategies/feed.strategy.js';
import { ThreadStrategy } from './strategies/thread.strategy.js';
import type { Strategy } from './strategies/strategy.js';
import type { CollectorConfig, ProfileConfig } from './config/config.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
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
        console.warn(`[${this.profileConfig.name}] Buffer overflow: dropped ${dropped} oldest tweets`);
      }

      if (
        this.threadStrategy &&
        tweet.conversationId &&
        tweet.conversationId !== tweet.restId
      ) {
        this.threadStrategy.enqueue(
          `https://x.com/i/status/${tweet.conversationId}`,
        );
      }
    }

    if (newCount > 0) {
      console.log(`[${this.profileConfig.name}] ${endpoint}: +${newCount} tweets (buffer: ${this.pendingTweets.length})`);
    }

    if (this.pendingTweets.length >= 10) {
      this.flushPending().catch((err) => {
        console.error(`[${this.profileConfig.name}] Auto-flush failed:`, err);
      });
    }
  }

  private async flushPending(): Promise<void> {
    if (this.pendingTweets.length === 0) return;

    const observations = this.pendingTweets.map((tweet) =>
      mapTweetToObservation(tweet, this.hmacKey, this.config.api.tier),
    );

    this.pendingTweets = [];

    try {
      await this.uploader.upload(observations, this.collectorHash);
      this.stats.tweetsUploaded += observations.length;
      this.stats.batchesSent++;
      console.log(
        `[${this.profileConfig.name}] Uploaded ${observations.length} observations (total: ${this.stats.tweetsUploaded})`,
      );
    } catch (err) {
      this.stats.errors++;
      console.error(`[${this.profileConfig.name}] Upload failed:`, err);
    }
  }

  async run(strategyFilter?: string[]): Promise<void> {
    const name = this.profileConfig.name;
    console.log(`[${name}] Starting (collector: ${this.collectorHash.slice(0, 12)}...)`);

    const allStrategies = this.buildStrategies();
    const strategies = strategyFilter
      ? allStrategies.filter((s) => strategyFilter.includes(s.name))
      : allStrategies;

    if (strategies.length === 0) {
      console.log(`[${name}] No strategies enabled or matched filter`);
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
        this.handleResponse(json, endpoint),
      );

      for (const strategy of strategies) {
        console.log(`[${name}] Running strategy: ${strategy.name}`);

        const ctx = {
          randomDelay: async (min: number, max: number) => {
            const ms = min + Math.floor(Math.random() * (max - min));
            await new Promise((r) => setTimeout(r, ms));
          },
          onTweetsCollected: (count: number) => {
            console.log(`[${name}] ${strategy.name}: ${count} tweets in view`);
          },
        };

        try {
          await strategy.execute(page, ctx);
        } catch (err) {
          console.error(`[${name}] Strategy ${strategy.name} failed:`, err);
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
    console.log(
      `[${name}] Done. Collected: ${this.stats.tweetsCollected}, Uploaded: ${this.stats.tweetsUploaded}, Dupes: ${this.stats.duplicatesSkipped}, Errors: ${this.stats.errors}`,
    );
  }
}

export class Collector {
  private readonly config: CollectorConfig;
  private hmacKey!: Buffer;

  constructor(config: CollectorConfig) {
    this.config = config;
  }

  private initHmacKey(dataDir: string): void {
    const keyPath = join(dataDir, 'hmac-key.bin');

    if (existsSync(keyPath)) {
      const bytes = readFileSync(keyPath);
      this.hmacKey = importHmacKey(Buffer.from(bytes));
      console.log('[collector] Loaded existing HMAC key');
    } else {
      this.hmacKey = generateHmacKey();
      mkdirSync(dirname(keyPath), { recursive: true });
      writeFileSync(keyPath, this.hmacKey);
      console.log('[collector] Generated new HMAC key');
    }
  }

  /** Run all profiles in parallel, each with its own browser. */
  async collect(
    strategyFilter?: string[],
    dataDir = 'data',
  ): Promise<CollectorStats> {
    this.initHmacKey(dataDir);

    const profiles = this.config.profiles;
    console.log(`[collector] Launching ${profiles.length} profiles in parallel`);

    const runners = profiles.map(
      (p) => new ProfileRunner(p, this.config, this.hmacKey),
    );

    // Run all profiles concurrently
    const results = await Promise.allSettled(
      runners.map((runner) => runner.run(strategyFilter)),
    );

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
        console.error(`[collector] Profile ${name} crashed:`, (result as PromiseRejectedResult).reason);
        totalStats.errors++;
      } else {
        mergeStats(totalStats, runners[i]!.stats);
      }
    }

    console.log(
      `[collector] All profiles done. Collected: ${totalStats.tweetsCollected}, Uploaded: ${totalStats.tweetsUploaded}, Dupes: ${totalStats.duplicatesSkipped}, Errors: ${totalStats.errors}`,
    );

    return totalStats;
  }

  async daemon(dataDir = 'data'): Promise<never> {
    console.log('[collector] Starting daemon mode');

    while (true) {
      let stats: CollectorStats;
      try {
        stats = await this.collect(undefined, dataDir);
      } catch (err) {
        console.error('[collector] Daemon cycle failed:', err);
        stats = { tweetsCollected: 0, tweetsUploaded: 0, duplicatesSkipped: 0, batchesSent: 0, errors: 1 };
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
      console.log(`[collector] Cooldown: ${this.config.timing.cooldownMin} minutes`);
      await new Promise((r) => setTimeout(r, cooldownMs));
    }
  }
}
