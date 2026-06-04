import {
  Injectable,
  ConflictException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { REDIS_EPHEMERAL } from '@dissipate/common/redis/redis.module';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import Redis from 'ioredis';
import type { GraphScanScheduler } from './graph-scan.scheduler';

const SYNC_STATE_PREFIX = 'graph_sync:state:';
const SYNC_RATE_LIMIT_PREFIX = 'graph_sync:rate:';
const RATE_LIMIT_SECONDS = 86400; // 24 hours

export interface ScanJobPayload {
  user_id: string;
  platform: 'x_twitter';
  handle: string;
  tier: number;
  priority: number;
}

export type ScanStatus = 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';

export interface ScanState {
  status: ScanStatus;
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}

/**
 * Token used for lazy injection of GraphScanScheduler to break circular
 * dependency. GraphScanScheduler depends on ScanDispatcher (through
 * UserGraphSyncer), and ScanDispatcher triggers GraphScanScheduler.scanUser.
 */
export const GRAPH_SCANNER_TOKEN = Symbol('GRAPH_SCANNER');

@Injectable()
export class ScanDispatcher {
  constructor(
    @Inject(REDIS_EPHEMERAL) private readonly redis: Redis,
    @Inject(forwardRef(() => GRAPH_SCANNER_TOKEN))
    private readonly graphScanner: GraphScanScheduler,
    private readonly rabbitmq: RabbitmqPublisher
  ) {}

  /** Map tier to priority (higher number = higher priority). */
  private priorityForTier(tier: number, isTokenPurchase: boolean): number {
    if (isTokenPurchase) return 3;
    if (tier >= 3) return 2;
    return 1;
  }

  /** Request a network scan for a user. Enforces tier gate and rate limit. */
  // eslint-disable-next-line max-params -- pre-existing API surface; out of D1 scope, see D follow-up.
  async requestScan(
    userId: string,
    handle: string,
    tier: number,
    isTokenPurchase = false
  ): Promise<void> {
    // Check tier gate — tier 2+ required
    if (tier < 2 && !isTokenPurchase) {
      throw new ForbiddenException('Graph sync requires tier 2 or higher');
    }

    // Check rate limit (1 sync per 24h)
    const rateLimitKey = `${SYNC_RATE_LIMIT_PREFIX}${userId}`;
    const existing = await this.redis.get(rateLimitKey);
    if (existing && !isTokenPurchase) {
      throw new ConflictException('Graph sync already requested in the last 24 hours');
    }

    // Check if already pending/in-progress
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const currentState = await this.redis.get(stateKey);
    if (currentState) {
      const state: ScanState = JSON.parse(currentState);
      if (state.status === 'pending' || state.status === 'in_progress') {
        throw new ConflictException(`Graph sync already ${state.status}`);
      }
    }

    // Set state to pending
    const newState: ScanState = {
      status: 'pending',
      requested_at: new Date().toISOString(),
      completed_at: null,
      accounts_discovered: null,
      flagged_accounts: null,
    };
    await this.redis.set(stateKey, JSON.stringify(newState), 'EX', 7200); // TTL: 2h

    // Set rate limit
    await this.redis.set(rateLimitKey, '1', 'EX', RATE_LIMIT_SECONDS);

    // Try X API first, fallback to Playwright collector via q.graph.sync
    this.graphScanner.scanUser(userId).catch(async (err) => {
      console.warn(`[scan-dispatcher] X API scan failed for ${handle}: ${err.message ?? err}`);
      console.log(`[scan-dispatcher] Falling back to Playwright collector for ${handle}`);
      try {
        const priority = this.priorityForTier(tier, isTokenPurchase);
        await this.rabbitmq.publishToExchange('', 'q.graph.sync', {
          user_id: userId,
          platform: 'x_twitter',
          handle,
          tier,
          priority,
        });
        console.log(`[scan-dispatcher] Published to q.graph.sync for ${handle}`);
      } catch (fallbackErr) {
        console.error(
          `[scan-dispatcher] Playwright fallback also failed for ${handle}: ${fallbackErr}`
        );
        await this.updateScanState(userId, 'failed');
      }
    });

    console.log(
      `[scan-dispatcher] Scan started for ${handle} (user: ${userId}, priority: ${this.priorityForTier(tier, isTokenPurchase)})`
    );
  }

  /** Get current scan status for a user. */
  async getScanStatus(userId: string): Promise<ScanState> {
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const raw = await this.redis.get(stateKey);
    if (!raw) {
      return {
        status: 'idle',
        requested_at: null,
        completed_at: null,
        accounts_discovered: null,
        flagged_accounts: null,
      };
    }
    return JSON.parse(raw);
  }

  /** Update scan state (called by GraphScanner when results arrive or on failure). */
  // eslint-disable-next-line max-params -- pre-existing API surface; out of D1 scope, see D follow-up.
  async updateScanState(
    userId: string,
    status: ScanStatus,
    accountsDiscovered?: number,
    flaggedAccounts?: number
  ): Promise<void> {
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const raw = await this.redis.get(stateKey);
    const current: ScanState = raw
      ? JSON.parse(raw)
      : {
          status: 'idle',
          requested_at: null,
          completed_at: null,
          accounts_discovered: null,
          flagged_accounts: null,
        };

    current.status = status;
    if (status === 'complete' || status === 'failed') {
      current.completed_at = new Date().toISOString();
    }
    if (accountsDiscovered !== undefined) {
      current.accounts_discovered = accountsDiscovered;
    }
    if (flaggedAccounts !== undefined) {
      current.flagged_accounts = flaggedAccounts;
    }

    // TTL: 24h for terminal states, 2h for in-progress
    const ttl = status === 'complete' || status === 'failed' ? 86400 : 7200;
    await this.redis.set(stateKey, JSON.stringify(current), 'EX', ttl);
  }
}
