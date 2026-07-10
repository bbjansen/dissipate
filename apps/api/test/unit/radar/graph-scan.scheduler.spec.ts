import { describe, expect, it, vi } from 'vitest';
import { GraphScanScheduler } from '../../../src/app/modules/radar/graph-scan.scheduler';

const NOW = Date.now();
const TWO_DAYS_AGO = new Date(NOW - 48 * 60 * 60 * 1000);
const ONE_HOUR_AGO = new Date(NOW - 60 * 60 * 1000);

function build(
  overrides: {
    acquired?: any;
    users?: any[];
    sync?: any;
    findById?: any;
    wellFormed?: boolean | ((v: unknown) => boolean);
  } = {}
) {
  const acquired = 'acquired' in overrides ? overrides.acquired : 'OK';
  const repo = {
    findTier2PlusUsers: vi.fn().mockResolvedValue(overrides.users ?? []),
    findById: vi.fn(
      overrides.findById ?? (async (id: string) => ({ id, x_tokens_encrypted: 'enc' }))
    ),
    updateSyncState: vi.fn().mockResolvedValue(undefined),
  };
  const userSyncer = {
    sync: vi.fn(
      overrides.sync ?? (async () => ({ followers: 1, following: 1, flagged: 0, inserted: 2 }))
    ),
  };
  const crypto = {
    isWellFormed: vi.fn(
      typeof overrides.wellFormed === 'function'
        ? overrides.wellFormed
        : () => overrides.wellFormed ?? true
    ),
  };
  const redis = {
    set: vi.fn().mockResolvedValue(acquired),
    del: vi.fn().mockResolvedValue(1),
  };
  return {
    scheduler: new GraphScanScheduler(
      repo as never,
      userSyncer as never,
      crypto as never,
      redis as never
    ),
    repo,
    userSyncer,
    crypto,
    redis,
  };
}

describe('GraphScanScheduler', () => {
  it('skips when the lock cannot be acquired', async () => {
    const { scheduler, repo } = build({ acquired: null });
    await scheduler.cronScan();
    expect(repo.findTier2PlusUsers).not.toHaveBeenCalled();
  });

  it('skips users whose tokens are not a well-formed encrypted envelope (no error spam)', async () => {
    const { scheduler, userSyncer, repo } = build({
      users: [{ id: 'seed-1', x_tokens_encrypted: 'noop', graph_last_synced_at: TWO_DAYS_AGO }],
      wellFormed: false,
    });
    await scheduler.cronScan();
    expect(userSyncer.sync).not.toHaveBeenCalled();
    expect(repo.updateSyncState).not.toHaveBeenCalled();
  });

  it('skips users inside the 24h cooldown', async () => {
    const { scheduler, userSyncer } = build({
      users: [{ id: 'u-1', graph_last_synced_at: ONE_HOUR_AGO }],
    });
    await scheduler.cronScan();
    expect(userSyncer.sync).not.toHaveBeenCalled();
  });

  it('syncs users past the 24h cooldown', async () => {
    const { scheduler, userSyncer } = build({
      users: [
        { id: 'u-1', graph_last_synced_at: TWO_DAYS_AGO },
        { id: 'u-2', graph_last_synced_at: null },
      ],
    });
    await scheduler.cronScan();
    expect(userSyncer.sync).toHaveBeenCalledTimes(2);
  });

  it('logs but does not abort when a single user sync throws', async () => {
    const { scheduler, repo, userSyncer, redis } = build({
      users: [
        { id: 'u-1', graph_last_synced_at: TWO_DAYS_AGO },
        { id: 'u-2', graph_last_synced_at: TWO_DAYS_AGO },
      ],
      sync: vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({
        followers: 1,
        following: 1,
        flagged: 0,
        inserted: 1,
      }),
    });
    await scheduler.cronScan();
    expect(userSyncer.sync).toHaveBeenCalledTimes(2);
    expect(repo.updateSyncState).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ graph_sync_error: expect.any(String) })
    );
    expect(redis.del).toHaveBeenCalledWith('graph-scanner:running');
  });

  it('scanUser throws when user is missing', async () => {
    const { scheduler } = build({ findById: async () => null });
    await expect(scheduler.scanUser('u-x')).rejects.toThrow(/not found/);
  });

  it('scanUser throws when X tokens are missing', async () => {
    const { scheduler } = build({
      findById: async () => ({ id: 'u-1', x_tokens_encrypted: null }),
      wellFormed: false,
    });
    await expect(scheduler.scanUser('u-1')).rejects.toThrow(/no usable X tokens/);
  });

  it('scanUser delegates to userSyncer.sync', async () => {
    const { scheduler, userSyncer } = build();
    const result = await scheduler.scanUser('u-1');
    expect(userSyncer.sync).toHaveBeenCalledOnce();
    expect(result).toEqual({ followers: 1, following: 1, flagged: 0 });
  });
});
