import { describe, expect, it, vi } from 'vitest';
import { UserGraphSyncer } from '../../../src/app/modules/radar/user-graph.syncer';

const USER = {
  id: 'u-1',
  x_user_id: 'x-1',
  x_tokens_encrypted: 'enc',
};

function build(overrides: { fetchSeq?: any[]; refresh?: any } = {}) {
  const fetchSeq = overrides.fetchSeq ?? [
    { status: 'ok', users: [{ id: 'a-1', username: 's-1' }], nextToken: null },
    { status: 'ok', users: [{ id: 'a-2', username: 's-2' }], nextToken: null },
  ];

  const repo = { updateSyncState: vi.fn().mockResolvedValue(undefined) };
  const fetcher = {
    fetchFollowers: vi.fn(),
    fetchFollowing: vi.fn(),
  };

  let followerCalls = 0;
  let followingCalls = 0;
  const half = Math.floor(fetchSeq.length / 2);
  fetcher.fetchFollowers.mockImplementation(
    async () => fetchSeq[followerCalls++] ?? { status: 'ok', users: [] }
  );
  fetcher.fetchFollowing.mockImplementation(
    async () => fetchSeq[half + followingCalls++] ?? { status: 'ok', users: [] }
  );

  const crypto = {
    decryptTokens: vi.fn(() => ({ access_token: 'a', refresh_token: 'r', expires_at: 0 })),
  };
  const tokenRefresher = {
    refresh: vi.fn(async () => overrides.refresh ?? null),
  };
  const processor = {
    persistAndAlert: vi.fn(async () => ({
      followers: 1,
      following: 1,
      flagged: 0,
      inserted: 2,
    })),
  };
  const dispatcher = { updateScanState: vi.fn().mockResolvedValue(undefined) };

  return {
    syncer: new UserGraphSyncer(
      repo as never,
      fetcher as never,
      crypto as never,
      tokenRefresher as never,
      processor as never,
      dispatcher as never
    ),
    repo,
    fetcher,
    processor,
    dispatcher,
    tokenRefresher,
  };
}

describe('UserGraphSyncer', () => {
  it('paginates both directions, persists, and marks scan complete', async () => {
    const { syncer, processor, dispatcher } = build();
    await syncer.sync(USER as never);
    expect(processor.persistAndAlert).toHaveBeenCalledOnce();
    expect(dispatcher.updateScanState).toHaveBeenCalledWith('u-1', 'in_progress');
    expect(dispatcher.updateScanState).toHaveBeenCalledWith('u-1', 'complete', 2, 0);
  });

  it('refreshes the token on token_expired and retries', async () => {
    const { syncer, tokenRefresher, processor } = build({
      fetchSeq: [
        { status: 'token_expired' },
        { status: 'ok', users: [{ id: 'a-1', username: 's-1' }], nextToken: null },
        { status: 'ok', users: [{ id: 'a-2', username: 's-2' }], nextToken: null },
      ],
      refresh: 'new-a',
    });
    await syncer.sync(USER as never);
    expect(tokenRefresher.refresh).toHaveBeenCalled();
    expect(processor.persistAndAlert).toHaveBeenCalledOnce();
  });

  it('throws when X API returns 0 followers + 0 following', async () => {
    const { syncer, repo, dispatcher } = build({
      fetchSeq: [
        { status: 'ok', users: [], nextToken: null },
        { status: 'ok', users: [], nextToken: null },
      ],
    });
    await expect(syncer.sync(USER as never)).rejects.toThrow(/0 followers and 0 following/);
    expect(dispatcher.updateScanState).toHaveBeenCalledWith('u-1', 'failed');
    expect(repo.updateSyncState).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ graph_sync_error: expect.stringContaining('0 followers') })
    );
  });
});
