import { Injectable, ConflictException, ForbiddenException } from '@nestjs/common';
import { RabbitmqService } from '../../../../../../libs/common/rabbitmq/rabbitmq.service';
import { REDIS_EPHEMERAL } from '../../../../../../libs/common/redis/redis.module';
import { Inject } from '@nestjs/common';
import Redis from 'ioredis';

const QUEUE_NAME = 'q.graph.sync';
const SYNC_STATE_PREFIX = 'graph_sync:state:';
const SYNC_RATE_LIMIT_PREFIX = 'graph_sync:rate:';
const RATE_LIMIT_SECONDS = 86400; // 24 hours

export interface GraphSyncJobPayload {
  user_id: string;
  platform: 'x_twitter';
  handle: string;
  tier: number;
  priority: number;
}

export type SyncStatus = 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';

export interface SyncState {
  status: SyncStatus;
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}

@Injectable()
export class GraphSyncDispatcher {
  constructor(
    private readonly rabbitmq: RabbitmqService,
    @Inject(REDIS_EPHEMERAL) private readonly redis: Redis,
  ) {}

  /** Map tier to RabbitMQ priority (higher number = higher priority). */
  private priorityForTier(tier: number, isTokenPurchase: boolean): number {
    if (isTokenPurchase) return 3;
    if (tier >= 3) return 2;
    return 1;
  }

  /** Request a graph sync for a user. Enforces tier gate and rate limit. */
  async requestSync(
    userId: string,
    handle: string,
    tier: number,
    isTokenPurchase = false,
  ): Promise<void> {
    // Check tier gate -- tier 2+ required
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
      const state: SyncState = JSON.parse(currentState);
      if (state.status === 'pending' || state.status === 'in_progress') {
        throw new ConflictException(`Graph sync already ${state.status}`);
      }
    }

    // Set state to pending
    const newState: SyncState = {
      status: 'pending',
      requested_at: new Date().toISOString(),
      completed_at: null,
      accounts_discovered: null,
      flagged_accounts: null,
    };
    await this.redis.set(stateKey, JSON.stringify(newState), 'EX', 7200); // TTL: 2h

    // Set rate limit
    await this.redis.set(rateLimitKey, '1', 'EX', RATE_LIMIT_SECONDS);

    // Publish to priority queue via RabbitmqService
    const priority = this.priorityForTier(tier, isTokenPurchase);
    const payload: GraphSyncJobPayload = {
      user_id: userId,
      platform: 'x_twitter',
      handle,
      tier,
      priority,
    };

    // Assert and send directly to the queue (no exchange needed for direct queue publish)
    await this.rabbitmq.assertQueue(QUEUE_NAME, {
      durable: true,
      arguments: { 'x-max-priority': 3 },
    });

    // Use publishToExchange with default exchange '' and routing key = queue name
    await this.rabbitmq.publishToExchange('', QUEUE_NAME, payload);

    console.log(
      `[graph-sync-dispatcher] Queued sync for ${handle} (user: ${userId}, priority: ${priority})`,
    );
  }

  /** Get current sync status for a user. */
  async getSyncStatus(userId: string): Promise<SyncState> {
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

  /** Update sync state (called by ingestion when results arrive or on failure). */
  async updateSyncState(
    userId: string,
    status: SyncStatus,
    accountsDiscovered?: number,
    flaggedAccounts?: number,
  ): Promise<void> {
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const raw = await this.redis.get(stateKey);
    const current: SyncState = raw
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
