import { describe, expect, it, vi } from 'vitest';
import { InitialTweetSyncer } from '../../../src/app/modules/tweet-sync/initial-tweet.syncer';

const USER = { id: 'u-1', x_user_id: 'x-1', x_tokens_encrypted: 'enc' };

function build(overrides: { user?: any; fetchStatus?: any; refresh?: any } = {}) {
  const userValue = 'user' in overrides ? overrides.user : USER;
  const repo = { findById: vi.fn().mockResolvedValue(userValue) };
  const fetcher = {
    fetchTweets: vi.fn().mockResolvedValue(overrides.fetchStatus ?? { status: 'no_data' }),
  };
  const crypto = {
    decryptTokens: vi.fn(() => ({ access_token: 'a', refresh_token: 'r', expires_at: 0 })),
  };
  const processor = { processResult: vi.fn().mockResolvedValue(undefined) };
  const tokenRefresher = {
    refresh: vi.fn().mockResolvedValue(overrides.refresh ?? null),
  };
  return {
    syncer: new InitialTweetSyncer(
      repo as never,
      fetcher as never,
      crypto as never,
      processor as never,
      tokenRefresher as never
    ),
    repo,
    fetcher,
    processor,
    tokenRefresher,
  };
}

describe('InitialTweetSyncer', () => {
  it('returns early when the user does not exist', async () => {
    const { syncer, fetcher } = build({ user: null });
    await syncer.run('u-1');
    expect(fetcher.fetchTweets).not.toHaveBeenCalled();
  });

  it('fetches with a 7-day startTime and processes the result', async () => {
    const { syncer, fetcher, processor } = build({
      fetchStatus: { status: 'ok', tweets: [], authors: new Map(), includes: {} },
    });
    await syncer.run('u-1');
    const opts = fetcher.fetchTweets.mock.calls[0]![2];
    expect(opts.startTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(processor.processResult).toHaveBeenCalledTimes(1);
  });

  it('refreshes and retries on token_expired', async () => {
    const { syncer, fetcher, tokenRefresher, processor } = build({
      fetchStatus: { status: 'token_expired' },
      refresh: 'new-a',
    });
    fetcher.fetchTweets
      .mockResolvedValueOnce({ status: 'token_expired' })
      .mockResolvedValueOnce({ status: 'ok', tweets: [], authors: new Map(), includes: {} });
    await syncer.run('u-1');
    expect(tokenRefresher.refresh).toHaveBeenCalledTimes(1);
    expect(processor.processResult).toHaveBeenCalledTimes(1);
  });

  it('returns when token refresh fails', async () => {
    const { syncer, processor } = build({
      fetchStatus: { status: 'token_expired' },
      refresh: null,
    });
    await syncer.run('u-1');
    expect(processor.processResult).not.toHaveBeenCalled();
  });
});
