/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { XAuthRepository, CommunityUser } from '../x-auth/x-auth.repository';
import { XAuthService } from '../x-auth/x-auth.service';
import { TweetFetcher, FetchResult } from './tweet-fetcher';
import { TweetTransformer, type XApiUser } from './tweet-transformer';
import { ObservationIngestion } from '../observation/ingestion/observation.ingestion';

const LOCK_KEY = 'tweet-sync:running';
const LOCK_TTL_SECONDS = 25 * 60; // 25 minutes
const USER_DELAY_MS = 500;

@Injectable()
export class TweetSyncService {
  private readonly logger = new Logger(TweetSyncService.name);
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly repo: XAuthRepository,
    private readonly xAuthService: XAuthService,
    private readonly fetcher: TweetFetcher,
    private readonly transformer: TweetTransformer,
    private readonly ingestion: ObservationIngestion,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {
    this.clientId = this.config.get<string>('X_CLIENT_ID')!;
    this.clientSecret = this.config.get<string>('X_CLIENT_SECRET')!;
  }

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
          await this.syncUser(user);
        } catch (err) {
          this.logger.error(`Tweet sync failed for user ${user.id}: ${err}`);
        }
        await this.delay(USER_DELAY_MS);
      }
    } finally {
      await this.redis.del(LOCK_KEY);
    }
  }

  async initialSync(userId: string): Promise<void> {
    const user = await this.repo.findById(userId);
    if (!user) return;

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const tokens = this.xAuthService.decryptTokens(user.x_tokens_encrypted);

    const result = await this.fetcher.fetchTweets(user.x_user_id, tokens.access_token, {
      startTime: sevenDaysAgo,
    });

    if (result.status === 'token_expired') {
      const refreshed = await this.handleTokenRefresh(user, tokens.refresh_token);
      if (!refreshed) return;
      const retryResult = await this.fetcher.fetchTweets(user.x_user_id, refreshed, {
        startTime: sevenDaysAgo,
      });
      await this.processResult(retryResult, user);
      return;
    }

    await this.processResult(result, user);
  }

  private async syncUser(user: CommunityUser): Promise<void> {
    const tokens = this.xAuthService.decryptTokens(user.x_tokens_encrypted);
    let accessToken = tokens.access_token;

    // Forward sync — new tweets since last cursor
    const forwardResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
      sinceId: user.tweet_sync_cursor ?? undefined,
    });

    if (forwardResult.status === 'token_expired') {
      const refreshed = await this.handleTokenRefresh(user, tokens.refresh_token);
      if (!refreshed) return;
      accessToken = refreshed;
      const retryResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
        sinceId: user.tweet_sync_cursor ?? undefined,
      });
      await this.processResult(retryResult, user);
    } else if (forwardResult.status === 'rate_limited') {
      return; // Skip, retry next cycle
    } else {
      await this.processResult(forwardResult, user);
    }

    // Backfill — one page of older tweets
    if (!user.tweet_backfill_complete) {
      const backfillResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
        untilId: user.tweet_backfill_cursor ?? undefined,
      });

      if (backfillResult.status === 'ok' && backfillResult.tweets.length > 0) {
        await this.processObservations(backfillResult, user);
        await this.repo.updateSyncState(user.id, {
          tweet_backfill_cursor: backfillResult.oldestId ?? null,
        });
      } else if (backfillResult.status === 'no_data') {
        await this.repo.updateSyncState(user.id, {
          tweet_backfill_complete: true,
        });
      }
    }
  }

  private async processResult(result: FetchResult, user: CommunityUser): Promise<void> {
    if (result.status !== 'ok' || result.tweets.length === 0) return;

    await this.processObservations(result, user);

    await this.repo.updateSyncState(user.id, {
      tweet_sync_cursor: result.newestId ?? user.tweet_sync_cursor,
      tweet_last_synced_at: new Date(),
    });
  }

  private async processObservations(result: FetchResult, user: CommunityUser): Promise<void> {
    const defaultAuthor: XApiUser = {
      id: user.x_user_id,
      username: user.x_handle,
      created_at: user.x_account_created_at?.toISOString() ?? undefined,
      public_metrics: {
        followers_count: user.x_followers_count ?? 0,
        following_count: user.x_following_count ?? 0,
        tweet_count: user.x_tweet_count ?? 0,
        listed_count: user.x_listed_count ?? 0,
      },
    };

    for (const tweet of result.tweets) {
      const author = result.authors.get(tweet.author_id) ?? defaultAuthor;
      const observation = this.transformer.transform(tweet, author, result.includes);

      try {
        await this.ingestion.processItem(
          observation as any,
          { collector_id: user.id, trust_tier: 'community' } as any,
          '0.0.0-server',
          0,
          3
        );
      } catch (err) {
        this.logger.warn(`Failed to process tweet ${tweet.id}: ${err}`);
      }
    }
  }

  private async handleTokenRefresh(
    user: CommunityUser,
    refreshToken: string
  ): Promise<string | null> {
    const newTokens = await this.fetcher.refreshToken(
      refreshToken,
      this.clientId,
      this.clientSecret
    );
    if (!newTokens) {
      await this.repo.updateSyncState(user.id, { tweet_sync_error: 'token_revoked' });
      this.logger.warn(`Token revoked for user ${user.id}`);
      return null;
    }

    const encrypted = this.xAuthService.encryptTokens({
      access_token: newTokens.access_token,
      refresh_token: newTokens.refresh_token,
      expires_at: newTokens.expires_at,
    });
    await this.repo.updateSyncState(user.id, { x_tokens_encrypted: encrypted });
    return newTokens.access_token;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
