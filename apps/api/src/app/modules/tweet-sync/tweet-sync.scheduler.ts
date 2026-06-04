import { Inject, Injectable, Logger } from '@nestjs/common';
// `@Cron` import retained for the disabled cron declaration below — re-enable when the X API v2 paid-credit budget allows.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { Cron } from '@nestjs/schedule';
import Redis from 'ioredis';
import { delay } from '@dissipate/common/utils/delay.util';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { XAuthRepository } from '../x-auth/x-auth.repository.js';
import { UserTweetSyncer } from './user-tweet.syncer.js';

const LOCK_KEY = 'tweet-sync:running';
const LOCK_TTL_SECONDS = 25 * 60; // 25 minutes
const USER_DELAY_MS = 500;

/**
 * Cron-driven orchestrator for the periodic tweet sync sweep.
 * Acquires a Redis lock so only one worker iterates the user list at a
 * time; per-user sync is delegated to {@link UserTweetSyncer}.
 *
 * The `@Cron` decorator is currently disabled because the X API v2
 * requires paid credits ($0.001/read) — re-enable when budget allows.
 */
@Injectable()
export class TweetSyncScheduler {
  private readonly logger = new Logger(TweetSyncScheduler.name);

  constructor(
    private readonly repo: XAuthRepository,
    private readonly userSyncer: UserTweetSyncer,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {}

  // Disabled: X API v2 requires paid credits ($0.001/read). Re-enable when budget allows.
  // @Cron('*/30 * * * *')
  async cronSync(): Promise<void> {
    const acquired = await this.redis.set(LOCK_KEY, '1', 'EX', LOCK_TTL_SECONDS, 'NX');
    if (!acquired) {
      this.logger.debug('Tweet sync already running, skipping');
      return;
    }

    try {
      const users = await this.repo.findTier2PlusUsers();
      this.logger.log(`Tweet sync starting for ${users.length} users`);

      for (const user of users) {
        try {
          await this.userSyncer.sync(user);
        } catch (err) {
          this.logger.error(`Tweet sync failed for user ${user.id}: ${err}`);
        }
        await delay(USER_DELAY_MS);
      }
    } finally {
      await this.redis.del(LOCK_KEY);
    }
  }
}
