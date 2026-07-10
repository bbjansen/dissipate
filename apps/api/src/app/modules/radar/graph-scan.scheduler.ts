import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import Redis from 'ioredis';
import { delay } from '@dissipate/common/utils/delay.util';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { XAuthRepository, type CommunityUser } from '../x-auth/x-auth.repository';
import { XTokenCrypto } from '../x-auth/x-token.crypto';
import { UserGraphSyncer } from './user-graph.syncer';

const LOCK_KEY = 'graph-scanner:running';
const LOCK_TTL_SECONDS = 25 * 60; // 25 minutes
const USER_DELAY_MS = 500;
const GRAPH_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Cron-driven orchestrator for the periodic graph-scan sweep. Acquires
 * a Redis lock, iterates tier 2+ users whose last sync is past the 24h
 * cooldown, and delegates per-user work to {@link UserGraphSyncer}.
 *
 * Also exposes the on-demand `scanUser(userId)` entry point that the
 * scan dispatcher + radar controller invoke (bypasses the cooldown).
 */
@Injectable()
export class GraphScanScheduler {
  private readonly logger = new Logger(GraphScanScheduler.name);

  // DI wiring: repo, syncer, token-crypto (owns the token-format check), redis-lock.
  // eslint-disable-next-line max-params -- 4 injected deps, not a god constructor
  constructor(
    private readonly repo: XAuthRepository,
    private readonly userSyncer: UserGraphSyncer,
    private readonly crypto: XTokenCrypto,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {}

  @Cron('*/30 * * * *')
  async cronScan(): Promise<void> {
    const acquired = await this.redis.set(LOCK_KEY, '1', 'EX', LOCK_TTL_SECONDS, 'NX');
    if (!acquired) {
      this.logger.debug('Graph scan already running, skipping');
      return;
    }

    try {
      const users = await this.repo.findTier2PlusUsers();
      this.logger.log(`Graph scan starting for ${users.length} users`);

      for (const user of users) {
        // Skip users whose stored tokens aren't a real encrypted envelope
        // (e.g. seed/placeholder rows like `noop`) — they can never be scanned,
        // so treat it as not-scannable rather than erroring every cycle.
        if (!this.crypto.isWellFormed(user.x_tokens_encrypted)) {
          this.logger.debug(`Skipping ${user.id}: no usable X tokens`);
          continue;
        }
        try {
          if (!this.isScanDue(user)) continue;
          await this.userSyncer.sync(user);
        } catch (err) {
          this.logger.error(`Graph scan failed for user ${user.id}: ${err}`);
          await this.repo.updateSyncState(user.id, { graph_sync_error: String(err) });
        }
        await delay(USER_DELAY_MS);
      }
    } finally {
      await this.redis.del(LOCK_KEY);
    }
  }

  /**
   * On-demand scan for a single user. Bypasses the 24h cooldown check.
   * Called by `ScanDispatcher.requestScan()` and the radar controller.
   */
  async scanUser(
    userId: string
  ): Promise<{ followers: number; following: number; flagged: number }> {
    const user = await this.repo.findById(userId);
    if (!user) throw new Error(`User ${userId} not found`);
    if (!this.crypto.isWellFormed(user.x_tokens_encrypted)) {
      throw new Error(`User ${userId} has no usable X tokens`);
    }
    const result = await this.userSyncer.sync(user);
    return {
      followers: result.followers,
      following: result.following,
      flagged: result.flagged,
    };
  }

  private isScanDue(user: CommunityUser): boolean {
    const lastSynced = user.graph_last_synced_at as Date | null | undefined;
    if (!lastSynced) return true;
    return Date.now() - lastSynced.getTime() > GRAPH_SYNC_INTERVAL_MS;
  }
}
