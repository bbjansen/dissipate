import { describe, expect, it, vi } from 'vitest';
import { UserTweetSyncer } from '../../../src/app/modules/tweet-sync/user-tweet.syncer';

const USER = {
  id: 'u-1',
  x_user_id: 'x-1',
  x_tokens_encrypted: 'enc',
  tweet_sync_cursor: null,
  tweet_backfill_cursor: null,
  tweet_backfill_complete: false,
};

function build(overrides: Partial<{ fetchStatus: any; refresh: any }> = {}) {
  const repo = { updateSyncState: vi.fn().mockResolvedValue(undefined) };
  const fetcher = {
    fetchTweets: vi.fn().mockResolvedValue(overrides.fetchStatus ?? { status: 'no_data' }),
  };
  const processor = {
    processResult: vi.fn().mockResolvedValue(undefined),
    processObservations: vi.fn().mockResolvedValue(undefined),
  };
  const tokenRefresher = {
    refresh: vi.fn().mockResolvedValue(overrides.refresh ?? null),
  };
  const crypto = {
    decryptTokens: vi.fn(() => ({ access_token: 'a', refresh_token: 'r', expires_at: 0 })),
  };
  return {
    syncer: new UserTweetSyncer(
      repo as never,
      fetcher as never,
      processor as never,
      tokenRefresher as never,
      crypto as never
    ),
    repo,
    fetcher,
    processor,
    tokenRefresher,
    crypto,
  };
}

describe('UserTweetSyncer', () => {
  it('returns early on rate_limited', async () => {
    const { syncer, processor } = build({ fetchStatus: { status: 'rate_limited' } });
    await syncer.sync(USER as never);
    expect(processor.processResult).not.toHaveBeenCalled();
  });

  it('refreshes the token + retries on token_expired and processes the retry', async () => {
    const { syncer, fetcher, tokenRefresher, processor } = build({
      fetchStatus: { status: 'token_expired' },
      refresh: 'new-a',
    });
    fetcher.fetchTweets
      .mockResolvedValueOnce({ status: 'token_expired' })
      .mockResolvedValueOnce({ status: 'ok', tweets: [], authors: new Map(), includes: {} });

    await syncer.sync({ ...USER, tweet_backfill_complete: true } as never);

    expect(tokenRefresher.refresh).toHaveBeenCalledWith({
      user: expect.anything(),
      refreshToken: 'r',
      failureMarker: 'tweet_sync_error',
    });
    expect(processor.processResult).toHaveBeenCalledTimes(1);
  });

  it('returns when token refresh fails', async () => {
    const { syncer, processor } = build({
      fetchStatus: { status: 'token_expired' },
      refresh: null,
    });
    await syncer.sync(USER as never);
    expect(processor.processResult).not.toHaveBeenCalled();
  });

  it('runs backfill when backfill is not complete and returns ok+tweets', async () => {
    const { syncer, fetcher, repo, processor } = build();
    fetcher.fetchTweets
      .mockResolvedValueOnce({ status: 'ok', tweets: [], authors: new Map(), includes: {} })
      .mockResolvedValueOnce({
        status: 'ok',
        tweets: [{ id: 'b1', author_id: 'x-1' }],
        authors: new Map(),
        includes: {},
        oldestId: 'b-cursor',
      });

    await syncer.sync(USER as never);

    expect(processor.processObservations).toHaveBeenCalledTimes(1);
    expect(repo.updateSyncState).toHaveBeenCalledWith('u-1', {
      tweet_backfill_cursor: 'b-cursor',
    });
  });

  it('marks backfill complete when fetcher reports no_data', async () => {
    const { syncer, fetcher, repo } = build();
    fetcher.fetchTweets
      .mockResolvedValueOnce({ status: 'ok', tweets: [], authors: new Map(), includes: {} })
      .mockResolvedValueOnce({ status: 'no_data' });

    await syncer.sync(USER as never);

    expect(repo.updateSyncState).toHaveBeenCalledWith('u-1', { tweet_backfill_complete: true });
  });
});
