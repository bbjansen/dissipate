import amqp from 'amqplib';
import { chromium, type Page, type Browser } from 'playwright';
import { SessionManager } from './browser/session.js';
import {
  parseGraphAccountsFromResponse,
  type GraphEndpoint,
  type RawGraphAccount,
} from './parser/graph.parser.js';
import { GraphSyncStrategy } from './strategies/graph-sync.strategy.js';
import {
  GraphUploader,
  type GraphAccountDto,
  type GraphSyncResultDto,
} from './pipeline/graph-uploader.js';
import { hmacHex } from './pipeline/pseudonymizer.js';
import type { ProfileConfig, TimingConfig } from './config/config.js';
import { logger } from './logger.js';

const QUEUE_NAME = 'q.graph.sync';

export interface GraphSyncJob {
  user_id: string;
  platform: string;
  handle: string;
  tier: number;
  priority: number;
}

export class GraphSyncJobHandler {
  static validateJob(data: unknown): data is GraphSyncJob {
    if (!data || typeof data !== 'object') return false;
    const d = data as Record<string, unknown>;
    return (
      typeof d.user_id === 'string' &&
      d.user_id.length > 0 &&
      typeof d.platform === 'string' &&
      typeof d.handle === 'string' &&
      d.handle.length > 0 &&
      typeof d.tier === 'number' &&
      typeof d.priority === 'number'
    );
  }

  static maxScrollsForTier(tier: number): number {
    if (tier <= 2) return 15;
    if (tier === 3) return 30;
    return 50; // token purchase -- full crawl
  }
}

export interface GraphSyncConsumerOptions {
  amqpUrl: string;
  apiBaseUrl: string;
  collectorHash: string;
  profile: ProfileConfig;
  timing: TimingConfig;
  hmacKey: Buffer;
  prefetch?: number;
}

export class GraphSyncConsumer {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private readonly opts: GraphSyncConsumerOptions;

  constructor(opts: GraphSyncConsumerOptions) {
    this.opts = opts;
  }

  async start(): Promise<void> {
    const { amqpUrl, prefetch = 1 } = this.opts;

    const connection = await amqp.connect(amqpUrl);
    this.connection = connection;
    const channel = await connection.createChannel();
    this.channel = channel;
    await channel.prefetch(prefetch);

    await channel.assertQueue(QUEUE_NAME, {
      durable: true,
      arguments: { 'x-max-priority': 3 },
    });

    console.log(`[graph-sync] Consuming from ${QUEUE_NAME}`);

    channel.consume(QUEUE_NAME, async (msg) => {
      if (!msg) return;

      let job: unknown;
      try {
        job = JSON.parse(msg.content.toString());
      } catch {
        console.error('[graph-sync] Invalid JSON in message, nacking');
        this.channel!.nack(msg, false, false);
        return;
      }

      if (!GraphSyncJobHandler.validateJob(job)) {
        console.error('[graph-sync] Invalid job payload, nacking:', job);
        this.channel!.nack(msg, false, false);
        return;
      }

      try {
        await this.processJob(job);
        this.channel!.ack(msg);
        console.log(`[graph-sync] Job complete for ${job.handle}`);
      } catch (err) {
        console.error(`[graph-sync] Job failed for ${job.handle}:`, err);
        // Requeue once, then dead-letter on second failure
        const redelivered = msg.fields.redelivered;
        this.channel!.nack(msg, false, !redelivered);
      }
    });
  }

  private async processJob(job: GraphSyncJob): Promise<void> {
    const { profile, timing, hmacKey, apiBaseUrl, collectorHash } = this.opts;
    const maxScrolls = GraphSyncJobHandler.maxScrollsForTier(job.tier);

    console.log(
      `[graph-sync] Processing: user=${job.user_id} handle=${job.handle} tier=${job.tier} maxScrolls=${maxScrolls}`,
    );

    const sessionManager = new SessionManager();
    const cookies = sessionManager.loadCookies(profile.cookies);
    const viewport = sessionManager.randomViewport(1280, 1920);

    const browser: Browser = await chromium.launch({ headless: true });
    const collectedAccounts: {
      account: RawGraphAccount;
      relationship: 'follows' | 'followed_by';
    }[] = [];

    try {
      const context = await sessionManager.createContext(browser, cookies, viewport);
      const page: Page = await context.newPage();

      // Attach response listener that captures graph responses
      const MAX_PENDING = 50;
      const pending: Promise<void>[] = [];
      const graphEndpointRe =
        /^https:\/\/(?:x|twitter)\.com\/i\/api\/graphql\/[^/]+\/(Followers|Following)/;

      page.on('response', (response) => {
        const url = response.url();
        const match = graphEndpointRe.exec(url);
        if (!match) return;
        if (response.status() !== 200) return;

        const endpoint = match[1] as GraphEndpoint;

        const p = response
          .json()
          .then((json) => {
            const accounts = parseGraphAccountsFromResponse(json, endpoint);
            const relationship =
              endpoint === 'Followers' ? 'followed_by' : 'follows';

            for (const account of accounts) {
              collectedAccounts.push({ account, relationship });
            }

            console.log(
              `[graph-sync] ${endpoint}: +${accounts.length} accounts (total: ${collectedAccounts.length})`,
            );
          })
          .catch(() => {})
          .finally(() => {
            const idx = pending.indexOf(p);
            if (idx !== -1) pending.splice(idx, 1);
          });

        if (pending.length >= MAX_PENDING) {
          const oldest = pending.shift()!;
          oldest.then(() => {}).catch(() => {});
        }

        pending.push(p);
      });

      // Run the graph sync strategy
      const strategy = new GraphSyncStrategy(job.handle, maxScrolls, timing);
      const ctx = {
        randomDelay: async (min: number, max: number) => {
          const ms = min + Math.floor(Math.random() * (max - min));
          await new Promise((r) => setTimeout(r, ms));
        },
        onTweetsCollected: () => {},
      };

      try {
        await strategy.execute(page, ctx);
      } catch (strategyErr) {
        console.warn(`[graph-sync] Strategy error (partial data may exist): ${strategyErr}`);
      }

      // Drain pending response handlers
      await Promise.all(pending);
      await context.close();
    } finally {
      await browser.close();
    }

    if (collectedAccounts.length === 0) {
      console.log(`[graph-sync] No accounts discovered for ${job.handle}`);
      return;
    }

    // Deduplicate by rest_id + relationship
    const seen = new Set<string>();
    const deduped: typeof collectedAccounts = [];
    for (const entry of collectedAccounts) {
      const key = `${entry.account.restId}:${entry.relationship}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(entry);
      }
    }

    // Map to DTO -- HMAC-hash the rest_id to match accounts table convention
    const accountDtos: GraphAccountDto[] = deduped.map((entry) => ({
      rest_id: hmacHex(entry.account.restId, hmacKey),
      screen_name: entry.account.screenName,
      followers_count: entry.account.followersCount,
      friends_count: entry.account.friendsCount,
      created_at: entry.account.createdAt,
      relationship: entry.relationship,
    }));

    const result: GraphSyncResultDto = {
      user_id: job.user_id,
      platform: 'x_twitter',
      handle: job.handle,
      accounts: accountDtos,
    };

    // Upload results
    const uploader = new GraphUploader({
      baseUrl: apiBaseUrl,
      collectorHash,
    });

    await uploader.upload(result);
    console.log(`[graph-sync] Uploaded ${accountDtos.length} accounts for ${job.handle}`);
  }

  async stop(): Promise<void> {
    if (this.channel) {
      await this.channel.close();
      this.channel = null;
    }
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
    }
  }
}
