import { describe, expect, it, vi } from 'vitest';
import { TweetFetchResultProcessor } from '../../../src/app/modules/tweet-sync/tweet-fetch-result.processor';

const USER = {
  id: 'u-1',
  x_user_id: 'x-1',
  x_handle: 'me',
  x_account_created_at: new Date('2020-01-01'),
  x_followers_count: 100,
  x_following_count: 50,
  x_tweet_count: 200,
  x_listed_count: 10,
  tweet_sync_cursor: 'cursor-1',
};

function build() {
  const repo = { updateSyncState: vi.fn().mockResolvedValue(undefined) };
  const transformer = {
    transform: vi.fn(() => ({ platform: 'x_twitter', platform_post_id: 'p1' })),
  };
  const ingestion = {
    processItem: vi.fn().mockResolvedValue({
      index: 0,
      status: 'accepted',
      observation_id: 'o1',
      rejection_code: null,
    }),
  };
  return {
    processor: new TweetFetchResultProcessor(
      repo as never,
      transformer as never,
      ingestion as never
    ),
    repo,
    transformer,
    ingestion,
  };
}

describe('TweetFetchResultProcessor', () => {
  it('processResult no-ops when status is not ok', async () => {
    const { processor, repo } = build();
    await processor.processResult({ status: 'rate_limited' } as never, USER as never);
    expect(repo.updateSyncState).not.toHaveBeenCalled();
  });

  it('processResult no-ops when tweets array is empty', async () => {
    const { processor, repo } = build();
    await processor.processResult({ status: 'ok', tweets: [] } as never, USER as never);
    expect(repo.updateSyncState).not.toHaveBeenCalled();
  });

  it('processResult advances the cursor when tweets arrive', async () => {
    const { processor, repo, ingestion } = build();
    await processor.processResult(
      {
        status: 'ok',
        tweets: [{ id: 't1', author_id: 'x-1' }],
        authors: new Map(),
        includes: {},
        newestId: 'new-cursor',
      } as never,
      USER as never
    );
    expect(ingestion.processItem).toHaveBeenCalledTimes(1);
    expect(repo.updateSyncState).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ tweet_sync_cursor: 'new-cursor' })
    );
  });

  it('processObservations resolves authors via the result map first, then default', async () => {
    const { processor, transformer } = build();
    const knownAuthor = { id: 'x-2', username: 'other' };
    await processor.processObservations(
      {
        status: 'ok',
        tweets: [
          { id: 't1', author_id: 'x-1' },
          { id: 't2', author_id: 'x-2' },
        ],
        authors: new Map([['x-2', knownAuthor]]),
        includes: {},
      } as never,
      USER as never
    );
    expect(transformer.transform).toHaveBeenCalledTimes(2);
    const author2 = (transformer.transform.mock.calls[1] as unknown[])[1];
    expect(author2).toBe(knownAuthor);
  });
});
