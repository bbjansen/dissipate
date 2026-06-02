import { describe, it, expect, beforeAll } from 'vitest';
import { LocalSQLiteStore } from '../src/workers/storage/local-sqlite.store';
import { LocalObservationRepo } from '../src/repositories/local-observation.repo';
import { LocalAccountRepo } from '../src/repositories/local-account.repo';
import type { StoredAccount, StoredObservation } from '../src/shared/types/observation.types';

const AUTHOR_HASH = 'a'.repeat(64);
const POST_HASH   = 'b'.repeat(64);
const TEXT_HASH   = 'c'.repeat(64);

const FAKE_ACCOUNT: StoredAccount = {
  author_id_hash: AUTHOR_HASH,
  platform: 'x_twitter',
  first_seen_at: '2026-05-17T10:00:00.000Z',
  last_seen_at:  '2026-05-17T10:00:00.000Z',
  obs_count: 0,
  followers: null,
  following: null,
  location: null,
};

const FAKE_OBS: StoredObservation = {
  platform: 'x_twitter',
  post_id_hash: POST_HASH,
  author_id_hash: AUTHOR_HASH,
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  text_hash: TEXT_HASH,
  text_length: 42,
  text_excerpt: null,
  language: null,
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
  urls_hashed: [],
  cascade_depth: 0,
  reply_to_id_hash: null,
  repost_of_id_hash: null,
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
  session_id: 'test-session-001',
};

// SKIPPED: pre-existing failure — wa-sqlite WASM cannot be fetched in the vitest
// environment. Will be re-enabled (and rewritten against the new SqliteDriver
// interface) in Phase 5 of the extension refactor.
describe.skip('LocalAccountRepo', () => {
  let store: LocalSQLiteStore;
  let repo: LocalAccountRepo;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
    repo = new LocalAccountRepo(store);
  });

  it('upserts a new account', async () => {
    await repo.upsert(FAKE_ACCOUNT);
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.author_id_hash).toBe(AUTHOR_HASH);
  });

  it('upserts idempotently — second upsert does not throw', async () => {
    await expect(repo.upsert(FAKE_ACCOUNT)).resolves.not.toThrow();
  });

  it('increments obs_count on incrementObsCount', async () => {
    await repo.incrementObsCount(AUTHOR_HASH);
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.obs_count).toBeGreaterThanOrEqual(1);
  });
});

// SKIPPED: pre-existing failure — same wa-sqlite WASM fetch issue.
describe.skip('LocalObservationRepo', () => {
  let store: LocalSQLiteStore;
  let obsRepo: LocalObservationRepo;
  let accRepo: LocalAccountRepo;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
    accRepo = new LocalAccountRepo(store);
    obsRepo = new LocalObservationRepo(store);
    await accRepo.upsert(FAKE_ACCOUNT);
  });

  it('inserts a new observation', async () => {
    await obsRepo.upsert(FAKE_OBS);
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.post_id_hash).toBe(POST_HASH);
  });

  it('upserts idempotently on duplicate post_id_hash', async () => {
    await expect(obsRepo.upsert(FAKE_OBS)).resolves.not.toThrow();
  });

  it('returns recent observations by text_hash within window', async () => {
    const rows = await obsRepo.findInWindow(TEXT_HASH, 30_000);
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });
});
