import { describe, expect, it, vi } from 'vitest';
import { TweetSyncScheduler } from '../../../src/app/modules/tweet-sync/tweet-sync.scheduler';

function build(overrides: { acquired?: unknown; users?: unknown[]; syncImpl?: unknown } = {}) {
  const acquiredValue = 'acquired' in overrides ? overrides.acquired : 'OK';
  const repo = { findTier2PlusUsers: vi.fn().mockResolvedValue(overrides.users ?? []) };
  const userSyncer = {
    sync: vi.fn((overrides.syncImpl as any) ?? (async () => undefined)),
  };
  const redis = {
    set: vi.fn().mockResolvedValue(acquiredValue),
    del: vi.fn().mockResolvedValue(1),
  };
  return {
    scheduler: new TweetSyncScheduler(repo as never, userSyncer as never, redis as never),
    repo,
    userSyncer,
    redis,
  };
}

describe('TweetSyncScheduler', () => {
  it('skips when the lock is already held', async () => {
    const { scheduler, repo } = build({ acquired: null });
    await scheduler.cronSync();
    expect(repo.findTier2PlusUsers).not.toHaveBeenCalled();
  });

  it('iterates tier 2+ users and releases the lock at the end', async () => {
    const { scheduler, userSyncer, redis } = build({
      users: [{ id: 'u-1' }, { id: 'u-2' }],
    });
    await scheduler.cronSync();
    expect(userSyncer.sync).toHaveBeenCalledTimes(2);
    expect(redis.del).toHaveBeenCalledWith('tweet-sync:running');
  });

  it('logs but does not abort when a single user sync throws', async () => {
    const { scheduler, userSyncer, redis } = build({
      users: [{ id: 'u-1' }, { id: 'u-2' }],
      syncImpl: vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(undefined),
    });
    await scheduler.cronSync();
    expect(userSyncer.sync).toHaveBeenCalledTimes(2);
    expect(redis.del).toHaveBeenCalledWith('tweet-sync:running');
  });
});
