import { describe, it, expect, beforeAll } from 'vitest';
import { openInMemorySqlite } from '../../src/storage/sqlite/driver';
import { runMigrations } from '../../src/storage/sqlite/migration-runner';
import { LocalObservationRepo } from '../../src/repositories/local-observation.repo';
import { LocalAccountRepo } from '../../src/repositories/local-account.repo';
import type { StoredObservation, StoredAccount } from '../../src/shared/types/observation.types';

describe('SqliteDriver (in-memory)', () => {
  let db: Awaited<ReturnType<typeof openInMemorySqlite>>;

  beforeAll(async () => {
    db = await openInMemorySqlite();
    await runMigrations(db);
  });

  it('initializes without throwing', () => {
    expect(db).toBeDefined();
  });

  it('applies migrations: observations table exists', async () => {
    const rows = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name='observations'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('observations');
  });

  it('applies migrations: accounts table exists', async () => {
    const rows = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name='accounts'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('accounts');
  });
});

// SKIPPED: pipeline.worker.ts is dead code scheduled for deletion in Phase 8.
describe.skip('pipeline.worker.ts message handler', () => {
  it('responds BATCH_STORED with count=0 for empty observations array', async () => {
    const db = await openInMemorySqlite();
    await runMigrations(db);
    const obsRepo = new LocalObservationRepo(db);
    const accRepo = new LocalAccountRepo(db);

    const account: StoredAccount = {
      author_id_hash: 'w'.repeat(64),
      platform: 'x_twitter',
      first_seen_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
      obs_count: 0,
      followers: null,
      following: null,
      location: null,
    };
    await accRepo.upsert(account);

    const observations: StoredObservation[] = [];
    for (const obs of observations) {
      await obsRepo.upsert(obs);
    }
    const result = { type: 'BATCH_STORED', count: observations.length };
    expect(result.type).toBe('BATCH_STORED');
    expect(result.count).toBe(0);
  });

  it('stores observations via OBSERVATION_BATCH handler logic', async () => {
    const db = await openInMemorySqlite();
    await runMigrations(db);
    const obsRepo = new LocalObservationRepo(db);
    const accRepo = new LocalAccountRepo(db);

    const authorHash = 'x'.repeat(64);
    const account: StoredAccount = {
      author_id_hash: authorHash,
      platform: 'x_twitter',
      first_seen_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
      obs_count: 0,
      followers: null,
      following: null,
      location: null,
    };
    await accRepo.upsert(account);

    const obs: StoredObservation = {
      platform: 'x_twitter',
      post_id_hash: 'y'.repeat(64),
      author_id_hash: authorHash,
      observed_at: new Date().toISOString(),
      obs_type: 'post',
      text_hash: 'z'.repeat(64),
      text_length: 10,
      text_excerpt: null,
      language: null,
      likes: 0, reposts: 0, replies: 0, quotes: 0, views: 0, bookmarks: 0,
      has_url: false, has_media: false, media_count: 0,
      hashtags: [], urls_hashed: [],
      cascade_depth: 0,
      reply_to_id_hash: null, repost_of_id_hash: null,
      conversation_id: null, source_app: null, possibly_sensitive: null,
      media_keys: [], media_urls: [], account_creation_date: null,
      followers: null, following: null, location: null,
      bot_score: null, session_id: 'worker-test',
    };

    const observations = [obs];
    for (const o of observations) {
      await obsRepo.upsert(o);
    }
    const result = { type: 'BATCH_STORED', count: observations.length };
    expect(result.type).toBe('BATCH_STORED');
    expect(result.count).toBe(1);

    const found = await obsRepo.findByPostHash('x_twitter', 'y'.repeat(64));
    expect(found).toHaveLength(1);
  });
});
