import { Injectable } from '@nestjs/common';
import { XAuthRepository } from '../x-auth/x-auth.repository.js';
import { XCommunityTokenRefresher } from '../x-auth/x-community-token.refresher.js';
import { XTokenCrypto } from '../x-auth/x-token.crypto.js';
import { TweetFetcher } from './tweet-fetcher.js';
import { TweetFetchResultProcessor } from './tweet-fetch-result.processor.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Public entry point for the user-initiated initial sync (called by
 * the controller after a fresh X SSO connect). Bypasses the cron-lock
 * + iteration paths {@link TweetSyncScheduler} owns.
 *
 * Facade composition (5 deps) — exempt per spec §3.5 facade rule.
 */
@Injectable()
export class InitialTweetSyncer {
  // eslint-disable-next-line max-params -- facade composing tweet-fetch + token-refresh + result-processing; exempt per spec §3.5.
  constructor(
    private readonly repo: XAuthRepository,
    private readonly fetcher: TweetFetcher,
    private readonly crypto: XTokenCrypto,
    private readonly processor: TweetFetchResultProcessor,
    private readonly tokenRefresher: XCommunityTokenRefresher
  ) {}

  async run(userId: string): Promise<void> {
    const user = await this.repo.findById(userId);
    if (!user) return;

    const sevenDaysAgo = new Date(Date.now() - SEVEN_DAYS_MS).toISOString();
    const tokens = this.crypto.decryptTokens(user.x_tokens_encrypted);

    const result = await this.fetcher.fetchTweets(user.x_user_id, tokens.access_token, {
      startTime: sevenDaysAgo,
    });

    if (result.status === 'token_expired') {
      const refreshed = await this.tokenRefresher.refresh({
        user,
        refreshToken: tokens.refresh_token,
        failureMarker: 'tweet_sync_error',
      });
      if (!refreshed) return;
      const retryResult = await this.fetcher.fetchTweets(user.x_user_id, refreshed, {
        startTime: sevenDaysAgo,
      });
      await this.processor.processResult(retryResult, user);
      return;
    }

    await this.processor.processResult(result, user);
  }
}
