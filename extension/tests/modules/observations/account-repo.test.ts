import { describe, it, expect, beforeAll } from 'vitest';

import { AccountRepo } from '../../../src/modules/observations/account.repo';
import type { StoredAccount } from '../../../src/modules/observations/types';
import { openInMemorySqlite, type SqliteDriver } from '../../../src/storage/sqlite/driver';
import { runMigrations } from '../../../src/storage/sqlite/migration-runner';

const AUTHOR_HASH = '1'.repeat(64);

const FAKE_ACCOUNT: StoredAccount = {
  author_id_hash: AUTHOR_HASH,
  platform: 'x_twitter',
  first_seen_at: '2026-06-01T09:00:00.000Z',
  last_seen_at: '2026-06-01T09:00:00.000Z',
  obs_count: 0,
  followers: 1200,
  following: 300,
  location: 'Amsterdam',
};

describe('AccountRepo', () => {
  let store: SqliteDriver;
  let repo: AccountRepo;

  beforeAll(async () => {
    store = await openInMemorySqlite();
    await runMigrations(store);
    repo = new AccountRepo(store);
  });

  it('upserts a new account', async () => {
    await repo.upsert(FAKE_ACCOUNT);
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.author_id_hash).toBe(AUTHOR_HASH);
    expect(found?.platform).toBe('x_twitter');
  });

  it('persists followers and following', async () => {
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.followers).toBe(1200);
    expect(found?.following).toBe(300);
    expect(found?.location).toBe('Amsterdam');
  });

  it('upserts idempotently — second upsert does not throw', async () => {
    await expect(repo.upsert(FAKE_ACCOUNT)).resolves.not.toThrow();
  });

  it('incrementObsCount increments by 1', async () => {
    const before = await repo.findById(AUTHOR_HASH);
    const countBefore = before?.obs_count ?? 0;
    await repo.incrementObsCount(AUTHOR_HASH);
    const after = await repo.findById(AUTHOR_HASH);
    expect(after?.obs_count).toBe(countBefore + 1);
  });

  it('incrementObsCount updates last_seen_at', async () => {
    const before = await repo.findById(AUTHOR_HASH);
    const lastSeenBefore = before?.last_seen_at ?? '';
    await new Promise((r) => setTimeout(r, 5));
    await repo.incrementObsCount(AUTHOR_HASH);
    const after = await repo.findById(AUTHOR_HASH);
    expect(after?.last_seen_at).not.toBe(lastSeenBefore);
  });

  it('findById returns null for unknown hash', async () => {
    const notFound = await repo.findById('0'.repeat(64));
    expect(notFound).toBeNull();
  });

  it('COALESCE-merges followers on conflict (does not overwrite with null)', async () => {
    // Upsert with null followers — the existing value should be kept
    const withoutFollowers: StoredAccount = {
      ...FAKE_ACCOUNT,
      last_seen_at: new Date().toISOString(),
      followers: null,
    };
    await repo.upsert(withoutFollowers);
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.followers).toBe(1200); // original value preserved
  });
});
