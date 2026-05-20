import { chromium, type Browser, type Page } from 'playwright';
import { SessionManager, type SessionProfile } from './browser/session.js';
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
import type { CollectorConfig } from './config/config.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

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

export class Collector {
  private readonly config: CollectorConfig;
  private readonly sessionManager = new SessionManager();
  private readonly dedup = new Deduplicator();
  private readonly uploader: Uploader;
  private readonly stats: CollectorStats = {
    tweetsCollected: 0,
    tweetsUploaded: 0,
    duplicatesSkipped: 0,
    batchesSent: 0,
    errors: 0,
  };

  private hmacKey!: Buffer;
  private browser: Browser | null = null;
  private profiles: SessionProfile[] = [];
  private currentProfileIndex = -1;
  private pendingTweets: RawTweet[] = [];
  private threadStrategy: ThreadStrategy | null = null;
  private activeCollectorHash: string;

  constructor(config: CollectorConfig) {
    this.config = config;
    this.activeCollectorHash = config.api.collectorHash;
    this.uploader = new Uploader({
      baseUrl: config.api.baseUrl,
      collectorHash: config.api.collectorHash,
      tier: config.api.tier,
      batchSize: 10,
    });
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
      console.log(`[collector] ${endpoint}: +${newCount} tweets (buffer: ${this.pendingTweets.length})`);
    }

    // Auto-flush when buffer reaches batch size
    if (this.pendingTweets.length >= 10) {
      this.flushPending().catch((err) => {
        console.error('[collector] Auto-flush failed:', err);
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
      await this.uploader.upload(observations, this.activeCollectorHash);
      this.stats.tweetsUploaded += observations.length;
      this.stats.batchesSent++;
      console.log(
        `[collector] Uploaded ${observations.length} observations (total: ${this.stats.tweetsUploaded})`,
      );
    } catch (err) {
      this.stats.errors++;
      console.error('[collector] Upload failed:', err);
    }
  }

  async collect(
    strategyFilter?: string[],
    dataDir = 'data',
  ): Promise<CollectorStats> {
    this.initHmacKey(dataDir);

    this.profiles = this.config.profiles.map((p) => ({
      name: p.name,
      cookies: p.cookies,
      stale: false,
    }));

    const allStrategies = this.buildStrategies();
    const strategies = strategyFilter
      ? allStrategies.filter((s) => strategyFilter.includes(s.name))
      : allStrategies;

    if (strategies.length === 0) {
      console.log('[collector] No strategies enabled or matched filter');
      return this.stats;
    }

    this.currentProfileIndex = this.sessionManager.nextProfile(this.profiles, -1);
    if (this.currentProfileIndex === -1) {
      console.error('[collector] All profiles are stale');
      return this.stats;
    }

    this.browser = await chromium.launch({
      headless: true,
    });

    try {
      const profile = this.profiles[this.currentProfileIndex]!;
      // Use per-profile collector hash if configured, otherwise fall back to global
      const profileConfig = this.config.profiles[this.currentProfileIndex]!;
      this.activeCollectorHash = profileConfig.collectorHash ?? this.config.api.collectorHash;
      console.log(`[collector] Using profile: ${profile.name} (collector: ${this.activeCollectorHash.slice(0, 12)}...)`);
      const cookies = this.sessionManager.loadCookies(profile.cookies);
      const viewport = this.sessionManager.randomViewport(1280, 1920);
      const context = await this.sessionManager.createContext(
        this.browser,
        cookies,
        viewport,
      );

      const page: Page = await context.newPage();

      const drainInterceptor = attachInterceptor(page, (json, endpoint) =>
        this.handleResponse(json, endpoint),
      );

      for (const strategy of strategies) {
        console.log(`[collector] Running strategy: ${strategy.name}`);

        const ctx = {
          randomDelay: async (min: number, max: number) => {
            const ms = min + Math.floor(Math.random() * (max - min));
            await new Promise((r) => setTimeout(r, ms));
          },
          onTweetsCollected: (count: number) => {
            console.log(`[collector] ${strategy.name}: ${count} tweets in view`);
          },
        };

        try {
          await strategy.execute(page, ctx);
        } catch (err) {
          console.error(`[collector] Strategy ${strategy.name} failed:`, err);
          this.stats.errors++;
        }

        // Wait for all pending response handlers to complete before flushing
        await drainInterceptor();
        await this.flushPending();
      }

      await context.close();
    } finally {
      await this.browser.close();
      this.browser = null;
    }

    await this.flushPending();

    console.log(
      `[collector] Done. Collected: ${this.stats.tweetsCollected}, Uploaded: ${this.stats.tweetsUploaded}, Dupes: ${this.stats.duplicatesSkipped}, Errors: ${this.stats.errors}`,
    );

    return this.stats;
  }

  async daemon(dataDir = 'data'): Promise<never> {
    console.log('[collector] Starting daemon mode');

    while (true) {
      try {
        await this.collect(undefined, dataDir);
      } catch (err) {
        console.error('[collector] Daemon cycle failed:', err);
        this.stats.errors++;
      }

      const healthPath = join(dataDir, this.config.daemon.healthFile);
      const health = {
        lastRun: new Date().toISOString(),
        stats: { ...this.stats },
        profiles: this.profiles.map((p) => ({ name: p.name, stale: p.stale })),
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
