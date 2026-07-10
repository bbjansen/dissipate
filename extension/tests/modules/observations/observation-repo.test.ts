import { describe, it, expect, beforeAll } from 'vitest';

import { AccountRepo } from '../../../src/modules/observations/account.repo';
import { ObservationRepo } from '../../../src/modules/observations/observation.repo';
import type { StoredAccount, StoredObservation } from '../../../src/modules/observations/types';
import { openInMemorySqlite, type SqliteDriver } from '../../../src/storage/sqlite/driver';
import { runMigrations } from '../../../src/storage/sqlite/migration-runner';

const AUTHOR_HASH = 'd'.repeat(64);
const POST_HASH = 'e'.repeat(64);
const TEXT_HASH = 'f'.repeat(64);

const FAKE_ACCOUNT: StoredAccount = {
  author_id_hash: AUTHOR_HASH,
  platform: 'x_twitter',
  first_seen_at: '2026-06-01T10:00:00.000Z',
  last_seen_at: '2026-06-01T10:00:00.000Z',
  obs_count: 0,
  followers: null,
  following: null,
  location: null,
};

const FAKE_OBS: StoredObservation = {
  platform: 'x_twitter',
  platform_post_id: POST_HASH,
  platform_author_id: AUTHOR_HASH,
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  text_hash: TEXT_HASH,
  text_length: 42,
  text_excerpt: 'hello world',
  language: 'en',
  dp_epsilon: 1.0,
  likes: 10,
  reposts: 2,
  replies: 1,
  quotes: 0,
  views: 500,
  bookmarks: 0,
  has_url: false,
  has_media: false,
  media_count: 0,
  hashtags: [],
  urls: [],
  cascade_depth: 0,
  reply_to_id: null,
  repost_of_id: null,
  conversation_id: null,
  source_app: null,
  possibly_sensitive: null,
  media_keys: [],
  media_urls: [],
  account_creation_date: null,
  followers: null,
  following: null,
  location: null,
  bot_score: null,
  session_id: 'test-session-obs-repo',
};

describe('ObservationRepo', () => {
  let store: SqliteDriver;
  let obsRepo: ObservationRepo;
  let accRepo: AccountRepo;

  beforeAll(async () => {
    store = await openInMemorySqlite();
    await runMigrations(store);
    accRepo = new AccountRepo(store);
    obsRepo = new ObservationRepo(store);
    // Satisfy FK constraint
    await accRepo.upsert(FAKE_ACCOUNT);
  });

  it('upserts a new observation', async () => {
    await obsRepo.upsert(FAKE_OBS);
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.platform_post_id).toBe(POST_HASH);
  });

  it('upserts idempotently on duplicate (platform, platform_post_id)', async () => {
    await expect(obsRepo.upsert(FAKE_OBS)).resolves.not.toThrow();
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows).toHaveLength(1);
  });

  it('MAX-merges engagement counts on conflict', async () => {
    const higherLikes: StoredObservation = { ...FAKE_OBS, likes: 9999 };
    await obsRepo.upsert(higherLikes);
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows[0]?.likes).toBe(9999);
  });

  it('findInWindow returns observations within the time window', async () => {
    const rows = await obsRepo.findInWindow(TEXT_HASH, 60_000);
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });

  it('findInWindow returns empty array for expired window', async () => {
    const rows = await obsRepo.findInWindow(TEXT_HASH, 0);
    expect(rows).toHaveLength(0);
  });

  it('updateBotScore sets bot_score on the row', async () => {
    await obsRepo.updateBotScore(POST_HASH, 0.87);
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows[0]?.bot_score).toBeCloseTo(0.87);
  });

  it('preserves boolean fields correctly', async () => {
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows[0]?.has_url).toBe(false);
    expect(rows[0]?.has_media).toBe(false);
  });

  it('persists text_excerpt', async () => {
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows[0]?.text_excerpt).toBe('hello world');
  });
});
