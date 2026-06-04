import { Injectable } from '@nestjs/common';
import { XAuthRepository, type CommunityUser } from '../x-auth/x-auth.repository.js';
import { XCommunityTokenRefresher } from '../x-auth/x-community-token.refresher.js';
import { XTokenCrypto } from '../x-auth/x-token.crypto.js';
import { TweetFetcher } from './tweet-fetcher.js';
import { TweetFetchResultProcessor } from './tweet-fetch-result.processor.js';

/**
 * Per-user tweet sync: forward (since last cursor) + a backfill page
 * if backfill is not yet complete. Forks off the cron path
 * ({@link TweetSyncScheduler}); the public initial-sync path lives in
 * {@link InitialTweetSyncer}.
 *
 * 4 deps; one is `XTokenCrypto` (auth-framework wiring, treated as
 * ConfigService-class per spec §3.2 note).
 */
@Injectable()
export class UserTweetSyncer {
  // eslint-disable-next-line max-params -- 4th dep is XTokenCrypto (auth-framework wiring, treated as ConfigService-class per spec §3.2 note).
  constructor(
    private readonly repo: XAuthRepository,
    private readonly fetcher: TweetFetcher,
    private readonly processor: TweetFetchResultProcessor,
    private readonly tokenRefresher: XCommunityTokenRefresher,
    private readonly crypto: XTokenCrypto
  ) {}

  async sync(user: CommunityUser): Promise<void> {
    const tokens = this.crypto.decryptTokens(user.x_tokens_encrypted);
    let accessToken = tokens.access_token;

    // Forward sync — new tweets since last cursor
    const forwardResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
      sinceId: user.tweet_sync_cursor ?? undefined,
    });

    if (forwardResult.status === 'token_expired') {
      const refreshed = await this.tokenRefresher.refresh({
        user,
        refreshToken: tokens.refresh_token,
        failureMarker: 'tweet_sync_error',
      });
      if (!refreshed) return;
      accessToken = refreshed;
      const retryResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
        sinceId: user.tweet_sync_cursor ?? undefined,
      });
      await this.processor.processResult(retryResult, user);
    } else if (forwardResult.status === 'rate_limited') {
      return; // Skip, retry next cycle
    } else {
      await this.processor.processResult(forwardResult, user);
    }

    if (!user.tweet_backfill_complete) {
      await this.runBackfill(user, accessToken);
    }
  }

  private async runBackfill(user: CommunityUser, accessToken: string): Promise<void> {
    const backfillResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
      untilId: user.tweet_backfill_cursor ?? undefined,
    });

    if (backfillResult.status === 'ok' && backfillResult.tweets.length > 0) {
      await this.processor.processObservations(backfillResult, user);
      await this.repo.updateSyncState(user.id, {
        tweet_backfill_cursor: backfillResult.oldestId ?? null,
      });
    } else if (backfillResult.status === 'no_data') {
      await this.repo.updateSyncState(user.id, { tweet_backfill_complete: true });
    }
  }
}
