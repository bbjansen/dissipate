import { describe, it, expect, beforeAll } from 'vitest';
import { openInMemorySqlite } from '../src/storage/sqlite/driver';
import { runMigrations } from '../src/storage/sqlite/migration-runner';
import { LocalObservationRepo } from '../src/repositories/local-observation.repo';
import { LocalAccountRepo } from '../src/repositories/local-account.repo';
import { detectTemporalCoAction } from '../src/analysis/tier1-analysis';
import type { StoredAccount, StoredObservation } from '../src/shared/types/observation.types';

const now     = new Date();
const minus10 = new Date(now.getTime() - 10_000).toISOString();
const minus20 = new Date(now.getTime() - 20_000).toISOString();
const minus60 = new Date(now.getTime() - 60_000).toISOString();

const SHARED_TEXT_HASH = 'd'.repeat(64);

function account(idHash: string): StoredAccount {
  return {
    author_id_hash: idHash, platform: 'x_twitter',
    first_seen_at: minus60, last_seen_at: now.toISOString(),
    obs_count: 1, followers: null, following: null, location: null,
  };
}

function obs(postHash: string, authorHash: string, observedAt: string, textHash = SHARED_TEXT_HASH): StoredObservation {
  return {
    platform: 'x_twitter', post_id_hash: postHash, author_id_hash: authorHash,
    observed_at: observedAt, obs_type: 'post', text_hash: textHash,
    text_length: 50, text_excerpt: null, language: null,
    likes: 0, reposts: 0, replies: 0, quotes: 0, views: 0, bookmarks: 0,
    has_url: false, has_media: false, media_count: 0, hashtags: [], urls_hashed: [],
    cascade_depth: 0,
    reply_to_id_hash: null, repost_of_id_hash: null,
    conversation_id: null, source_app: null, possibly_sensitive: null,
    media_keys: [], media_urls: [], account_creation_date: null,
    followers: null, following: null, location: null,
    bot_score: null, session_id: 'test-session',
  };
}

// Pad hashes to exactly 64 chars
const A1 = 'author1'.padEnd(64, '0');
const A2 = 'author2'.padEnd(64, '0');
const A3 = 'author3'.padEnd(64, '0');
const P1 = 'post1'.padEnd(64, '0');
const P2 = 'post2'.padEnd(64, '0');
const P3 = 'post3'.padEnd(64, '0');

// SKIPPED: pre-existing failure — wa-sqlite WASM cannot be fetched in the vitest
// environment. Will be re-enabled once tests/setup.ts is fixed or tier1 analysis
// is migrated onto the new SqliteDriver.
describe.skip('detectTemporalCoAction', () => {
  let obsRepo: LocalObservationRepo;
  let accRepo: LocalAccountRepo;

  beforeAll(async () => {
    const db = await openInMemorySqlite();
    await runMigrations(db);
    obsRepo = new LocalObservationRepo(db);
    accRepo = new LocalAccountRepo(db);

    // Three authors posting identical text within 30s window
    for (const [a, p, t] of [[A1, P1, minus10], [A2, P2, minus20], [A3, P3, minus10]] as const) {
      await accRepo.upsert(account(a));
      await obsRepo.upsert(obs(p, a, t));
    }
  });

  it('detects co-action when 3+ distinct authors share same text_hash within 30s', async () => {
    const result = await detectTemporalCoAction(obsRepo, SHARED_TEXT_HASH, 30_000);
    expect(result.isCoAction).toBe(true);
    expect(result.authorCount).toBeGreaterThanOrEqual(3);
  });

  it('does not flag when only 1 distinct author matches', async () => {
    const soloHash = 'solo'.padEnd(64, '0');
    const soloAuthor = 'solo_author'.padEnd(64, '0');
    await accRepo.upsert(account(soloAuthor));
    await obsRepo.upsert(obs('solo_post'.padEnd(64, '0'), soloAuthor, minus10, soloHash));

    const result = await detectTemporalCoAction(obsRepo, soloHash, 30_000);
    expect(result.isCoAction).toBe(false);
    expect(result.authorCount).toBe(1);
  });

  it('does not flag when only 2 authors are within the time window', async () => {
    const oldHash = 'old1'.padEnd(64, '1');
    const OA1 = 'old_a1'.padEnd(64, '0');
    const OA2 = 'old_a2'.padEnd(64, '0');
    const OA3 = 'old_a3'.padEnd(64, '0');
    for (const a of [OA1, OA2, OA3]) await accRepo.upsert(account(a));
    await obsRepo.upsert(obs('old_p1'.padEnd(64, '0'), OA1, minus10, oldHash));
    await obsRepo.upsert(obs('old_p2'.padEnd(64, '0'), OA2, minus20, oldHash));
    // Third observation is OUTSIDE the 30s window
    await obsRepo.upsert(obs('old_p3'.padEnd(64, '0'), OA3, minus60, oldHash));

    const result = await detectTemporalCoAction(obsRepo, oldHash, 30_000);
    expect(result.isCoAction).toBe(false); // Only 2 authors within window
  });

  it('returns coordinated_post_hashes when co-action is detected', async () => {
    const result = await detectTemporalCoAction(obsRepo, SHARED_TEXT_HASH, 30_000);
    expect(result.coordinated_post_hashes.length).toBeGreaterThanOrEqual(3);
  });
});
