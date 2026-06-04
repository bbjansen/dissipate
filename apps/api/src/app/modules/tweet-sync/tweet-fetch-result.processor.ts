import { Injectable, Logger } from '@nestjs/common';
import { XAuthRepository, type CommunityUser } from '../x-auth/x-auth.repository.js';
import { ObservationIngestion } from '../observation/ingestion/observation.ingestion.js';
import type { FetchResult } from './tweet-fetcher.js';
import { TweetTransformer, type XApiUser } from './tweet-transformer.js';

/**
 * Converts a {@link FetchResult} into ingestion calls. Encapsulates
 * the "build observation, push it through ObservationIngestion" loop
 * so per-user sync logic (forward + backfill, in {@link UserTweetSyncer}
 * and {@link InitialTweetSyncer}) does not branch on author resolution.
 */
@Injectable()
export class TweetFetchResultProcessor {
  private readonly logger = new Logger(TweetFetchResultProcessor.name);

  constructor(
    private readonly repo: XAuthRepository,
    private readonly transformer: TweetTransformer,
    private readonly ingestion: ObservationIngestion
  ) {}

  async processResult(result: FetchResult, user: CommunityUser): Promise<void> {
    if (result.status !== 'ok' || result.tweets.length === 0) return;
    await this.processObservations(result, user);
    await this.repo.updateSyncState(user.id, {
      tweet_sync_cursor: result.newestId ?? user.tweet_sync_cursor,
      tweet_last_synced_at: new Date(),
    });
  }

  async processObservations(result: FetchResult, user: CommunityUser): Promise<void> {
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
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- transformer output is DTO-shaped; cast preserves pre-split behaviour.
          observation as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- community-user "collector" envelope predates ObservationIngestion's collector schema; preserved for parity.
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
}
