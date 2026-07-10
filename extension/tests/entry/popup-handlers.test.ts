import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';

import { createPopupHandlers } from '../../src/entry/popup-handlers';
import { AccountRepo } from '../../src/modules/observations/account.repo';
import { ObservationRepo } from '../../src/modules/observations/observation.repo';
import type { StoredAccount, StoredObservation } from '../../src/modules/observations/types';
import { initFilterAuditTable } from '../../src/modules/shield';
import { openInMemorySqlite, type SqliteDriver } from '../../src/storage/sqlite/driver';
import { runMigrations } from '../../src/storage/sqlite/migration-runner';
import { tierStore } from '../../src/storage/kv/namespaces/tier-state.kv';
import {
  collectorHashStore,
  collectorIdStore,
  apiBaseUrlStore,
  dashboardUrlStore,
} from '../../src/storage/kv/namespaces/auth-keys.kv';

function account(hash: string, overrides: Partial<StoredAccount> = {}): StoredAccount {
  return {
    author_id_hash: hash,
    platform: 'x_twitter',
    first_seen_at: '2026-06-01T10:00:00.000Z',
    last_seen_at: new Date().toISOString(),
    obs_count: 0,
    followers: 100,
    following: 50,
    location: null,
    ...overrides,
  };
}

function observation(
  postHash: string,
  authorHash: string,
  overrides: Partial<StoredObservation> = {}
): StoredObservation {
  return {
    platform: 'x_twitter',
    platform_post_id: postHash,
    platform_author_id: authorHash,
    observed_at: new Date().toISOString(),
    obs_type: 'post',
    text_hash: 't'.repeat(64),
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
    source_app: 'Twitter Web App',
    possibly_sensitive: false,
    media_keys: [],
    media_urls: [],
    account_creation_date: null,
    followers: 100,
    following: 50,
    location: null,
    bot_score: null,
    session_id: 'sess-1',
    ...overrides,
  };
}

let db: SqliteDriver;
const ctx = { sender: {} as chrome.runtime.MessageSender };

async function seed(): Promise<void> {
  const accRepo = new AccountRepo(db);
  const obsRepo = new ObservationRepo(db);
  await accRepo.upsert(account('a'.repeat(64), { obs_count: 2 }));
  await accRepo.upsert(account('b'.repeat(64), { obs_count: 1 }));
  await obsRepo.upsert(observation('p1'.padEnd(64, '1'), 'a'.repeat(64)));
  await obsRepo.upsert(observation('p2'.padEnd(64, '2'), 'a'.repeat(64), { platform: 'reddit' }));
  await obsRepo.upsert(observation('p3'.padEnd(64, '3'), 'b'.repeat(64)));
}

beforeAll(async () => {
  db = await openInMemorySqlite();
  await runMigrations(db);
  await initFilterAuditTable(db);
});

beforeEach(async () => {
  await db.exec('DELETE FROM observations; DELETE FROM accounts;');
  await tierStore.remove();
  await collectorHashStore.remove();
  await collectorIdStore.remove();
  await apiBaseUrlStore.remove();
  await dashboardUrlStore.remove();
  await seed();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const call = (method: string) =>
  createPopupHandlers({ db, version: '9.9.9' })[method]!(
    { type: method, payload: undefined } as never,
    ctx
  );

describe('popup-handlers — GET_STATS', () => {
  it('returns a rich ExtensionStats snapshot the popup renders', async () => {
    await tierStore.set(2);
    await collectorHashStore.set('dsp_col_abc');
    await apiBaseUrlStore.set('http://localhost:3000');

    const res = (await call('GET_STATS')) as {
      data: {
        totalObservations: number;
        topPlatforms: Array<{ platform: string; count: number }>;
        tier: number;
        collectorHash: string | null;
        apiBaseUrl: string;
        dashboardUrl: string;
        extensionVersion: string;
      };
    };

    expect(res.data.totalObservations).toBe(3);
    expect(res.data.tier).toBe(2);
    expect(res.data.collectorHash).toBe('dsp_col_abc');
    expect(res.data.apiBaseUrl).toBe('http://localhost:3000');
    // Local-first default surfaced for the "Open Dashboard" connect action.
    expect(res.data.dashboardUrl).toBe('http://localhost:3002');
    expect(res.data.extensionVersion).toBe('9.9.9');
    const platforms = Object.fromEntries(res.data.topPlatforms.map((p) => [p.platform, p.count]));
    expect(platforms['x_twitter']).toBe(2);
    expect(platforms['reddit']).toBe(1);
  });

  it('defaults to tier 1 when nothing stored', async () => {
    const res = (await call('GET_STATS')) as { data: { tier: number } };
    expect(res.data.tier).toBe(1);
  });
});

describe('popup-handlers — ENROLL_COLLECTOR', () => {
  it('enrolls against the API and stores the collector key', async () => {
    await collectorHashStore.remove();
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ collector_key: 'dsp_col_fresh', collector_id: 'col-1', tier: 1 }),
      text: async () => '',
    }));
    vi.stubGlobal('fetch', fetchMock);

    const res = (await call('ENROLL_COLLECTOR')) as {
      data: { enrolled: boolean; collectorHash: string | null };
    };
    expect(res.data.enrolled).toBe(true);
    expect(res.data.collectorHash).toBe('dsp_col_fresh');

    // GET_STATS now reflects the enrolled identity → popup leaves the connect view.
    const stats = (await call('GET_STATS')) as { data: { collectorHash: string | null } };
    expect(stats.data.collectorHash).toBe('dsp_col_fresh');
  });
});

describe('popup-handlers — CLEAR_DATA', () => {
  it('wipes observations + accounts but preserves identity', async () => {
    await collectorHashStore.set('dsp_col_keepme');

    const before = (await call('GET_STATS')) as { data: { totalObservations: number } };
    expect(before.data.totalObservations).toBe(3);

    const cleared = (await call('CLEAR_DATA')) as { data: { cleared: boolean } };
    expect(cleared.data.cleared).toBe(true);

    const after = (await call('GET_STATS')) as {
      data: { totalObservations: number; collectorHash: string | null };
    };
    expect(after.data.totalObservations).toBe(0);
    // Identity survives a data wipe.
    expect(after.data.collectorHash).toBe('dsp_col_keepme');
  });
});
