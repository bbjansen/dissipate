import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';

import { createRpcHandlers, __rpcInternals } from '../../src/entry/rpc-methods';
import {
  collectorHashStore,
  collectorIdStore,
  apiBaseUrlStore,
  jwtTokenStore,
} from '../../src/storage/kv/namespaces/auth-keys.kv';
import { AccountRepo } from '../../src/modules/observations/account.repo';
import { ObservationRepo } from '../../src/modules/observations/observation.repo';
import type { StoredAccount, StoredObservation } from '../../src/modules/observations/types';
import { initFilterAuditTable, insertAuditEvents } from '../../src/modules/shield';
import {
  filterRulesStore,
  notificationSettingsStore,
} from '../../src/storage/kv/namespaces/notifications.kv';
import { openInMemorySqlite, type SqliteDriver } from '../../src/storage/sqlite/driver';
import { overlayEnabledStore, tierStore } from '../../src/storage/kv/namespaces/tier-state.kv';
import { runMigrations } from '../../src/storage/sqlite/migration-runner';

// ─── Fixtures ────────────────────────────────────────────────────────────────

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

beforeAll(async () => {
  db = await openInMemorySqlite();
  await runMigrations(db);
  await initFilterAuditTable(db);

  const accRepo = new AccountRepo(db);
  const obsRepo = new ObservationRepo(db);

  // Two authors, plus a co-action pair sharing one text_hash within 24h.
  await accRepo.upsert(account('a'.repeat(64), { obs_count: 3 }));
  await accRepo.upsert(account('b'.repeat(64), { platform: 'x_twitter', obs_count: 1 }));

  await obsRepo.upsert(observation('p1'.padEnd(64, '1'), 'a'.repeat(64)));
  await obsRepo.upsert(
    observation('p2'.padEnd(64, '2'), 'a'.repeat(64), { source_app: 'api-bot', platform: 'reddit' })
  );
  // Co-action: same text_hash 'c'*64 from two distinct authors.
  await obsRepo.upsert(
    observation('p3'.padEnd(64, '3'), 'a'.repeat(64), { text_hash: 'c'.repeat(64) })
  );
  await obsRepo.upsert(
    observation('p4'.padEnd(64, '4'), 'b'.repeat(64), { text_hash: 'c'.repeat(64) })
  );
});

beforeEach(async () => {
  await tierStore.remove();
  await filterRulesStore.remove();
  await notificationSettingsStore.remove();
  await overlayEnabledStore.remove();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('rpc-methods — reads', () => {
  it('getStats returns totals, platform breakdown and version', async () => {
    await tierStore.set(2);
    const stats = await __rpcInternals.getStats(db, '9.9.9');
    expect(stats.total).toBe(4);
    expect(stats.today).toBe(4);
    expect(stats.week).toBe(4);
    expect(stats.tier).toBe(2);
    expect(stats.version).toBe('9.9.9');
    // co-action: text_hash 'c' shared by 2 authors → 1 alert cluster
    expect(stats.alerts).toBe(1);
    const platforms = Object.fromEntries(stats.platforms.map((p) => [p.platform, p.count]));
    expect(platforms['x_twitter']).toBe(3);
    expect(platforms['reddit']).toBe(1);
  });

  it('getObservations returns items and total, honouring limit', async () => {
    const res = await __rpcInternals.getObservations(db, { limit: 2 });
    expect(res.total).toBe(4);
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toHaveProperty('post_id_hash');
    expect(res.items[0]).toHaveProperty('text_excerpt');
  });

  it('getObservations filters by platform', async () => {
    const res = await __rpcInternals.getObservations(db, { filter: 'reddit' });
    expect(res.total).toBe(1);
    expect(res.items[0]?.platform).toBe('reddit');
  });

  it('getAccounts returns accounts with total', async () => {
    const res = await __rpcInternals.getAccounts(db, { limit: 10 });
    expect(res.total).toBe(2);
    expect(res.items[0]).toHaveProperty('author_id_hash');
    expect(res.items[0]).toHaveProperty('obs_count');
  });

  it('getAccount returns a single account by hash, or null', async () => {
    const found = await __rpcInternals.getAccount(db, { id: 'a'.repeat(64) });
    expect(found?.author_id_hash).toBe('a'.repeat(64));
    expect(found?.obs_count).toBe(3);
    const missing = await __rpcInternals.getAccount(db, { id: 'z'.repeat(64) });
    expect(missing).toBeNull();
  });

  it('getAccountObservations returns only that author observations', async () => {
    const res = await __rpcInternals.getAccountObservations(db, { id: 'a'.repeat(64) });
    // author 'a' posted p1, p2, p3 (author 'b' posted p4)
    expect(res.total).toBe(3);
    expect(res.items.every((o) => o.author_id_hash === 'a'.repeat(64))).toBe(true);
  });

  it('getSourceBreakdown groups by source_app', async () => {
    const res = await __rpcInternals.getSourceBreakdown(db);
    const sources = Object.fromEntries(res.items.map((i) => [i.source, i.count]));
    expect(sources['api-bot']).toBe(1);
    expect(sources['Twitter Web App']).toBe(3);
  });

  it('getCoActionAlerts returns clusters with >1 author', async () => {
    const res = await __rpcInternals.getCoActionAlerts(db);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.text_hash).toBe('c'.repeat(64));
    expect(res.items[0]?.author_count).toBe(2);
  });

  it('getNarratives returns a well-formed empty shape (no local source)', () => {
    expect(__rpcInternals.getNarratives()).toEqual({ items: [] });
  });

  it('getPersonalData returns a 0–100 feed health score', async () => {
    const res = await __rpcInternals.getPersonalData(db, '1.0.0');
    expect(res.feedHealthScore).toBeGreaterThanOrEqual(0);
    expect(res.feedHealthScore).toBeLessThanOrEqual(100);
    // No filter-audit events seeded → nothing flagged → perfect health.
    expect(res.feedHealthScore).toBe(100);
  });
});

describe('rpc-methods — settings', () => {
  it('getSettings returns defaults when nothing stored', async () => {
    const settings = await __rpcInternals.getSettings();
    expect(settings.tier).toBe(1);
    expect(settings.filters).toEqual([]);
    expect(settings.notifications).toEqual({});
    expect(settings.overlayEnabled).toBe(true);
    expect(settings.overlayMinSeverity).toBe('low');
  });

  it('updateSettings persists filters, notifications and overlay prefs', async () => {
    const rules = [
      {
        id: 'r1',
        type: 'source',
        operator: 'contains',
        value: 'bot',
        action: 'hide' as const,
        enabled: true,
      },
    ];
    const after = await __rpcInternals.updateSettings({
      filters: rules,
      notifications: { bot_detected: true },
      overlayEnabled: false,
      overlayMinSeverity: 'high',
    });
    expect(after.filters).toEqual(rules);
    expect(after.notifications).toEqual({ bot_detected: true });
    expect(after.overlayEnabled).toBe(false);
    expect(after.overlayMinSeverity).toBe('high');
    // Persisted to the store, not just echoed.
    expect(await filterRulesStore.get()).toEqual(rules);
  });

  it('updateSettings ignores tier (no entitlement escalation via RPC)', async () => {
    await tierStore.set(1);
    await __rpcInternals.updateSettings({ tier: 3 } as Record<string, unknown>);
    expect(await tierStore.get()).toBe(1);
  });
});

describe('rpc-methods — dispatch', () => {
  const ctx = { sender: {} as chrome.runtime.MessageSender };

  it('dispatches a known method through the RPC handler', async () => {
    const handlers = createRpcHandlers({ db, version: '2.0.0' });
    const result = (await handlers.RPC!(
      { type: 'RPC', payload: { method: 'getStats', params: {} } },
      ctx
    )) as { total: number };
    expect(result.total).toBe(4);
  });

  it('throws for an unknown method', async () => {
    const handlers = createRpcHandlers({ db, version: '2.0.0' });
    await expect(
      handlers.RPC!({ type: 'RPC', payload: { method: 'nope', params: {} } }, ctx)
    ).rejects.toThrow(/Unknown RPC method/);
  });

  it('getAuditEvents returns paginated local filter actions, newest first', async () => {
    await insertAuditEvents(db, [
      {
        post_id_hash: 'h1'.padEnd(64, '1'),
        rule_id: 'r-bot',
        rule_type: 'automation',
        action: 'hide',
        matched_value: '0.9',
        created_at: '2026-07-01T10:00:00.000Z',
      },
      {
        post_id_hash: 'h2'.padEnd(64, '2'),
        rule_id: 'r-scam',
        rule_type: 'text',
        action: 'flag',
        matched_value: 'free crypto',
        created_at: '2026-07-02T10:00:00.000Z',
      },
    ]);
    const handlers = createRpcHandlers({ db, version: '2.0.0' });
    const result = (await handlers.RPC!(
      { type: 'RPC', payload: { method: 'getAuditEvents', params: { limit: 1, offset: 0 } } },
      ctx
    )) as { items: Array<{ rule_id: string; created_at: string }>; total: number };
    expect(result.total).toBe(2);
    expect(result.items).toHaveLength(1);
    // newest first → the 2026-07-02 flag event
    expect(result.items[0]!.rule_id).toBe('r-scam');
  });
});

describe('rpc-methods — extension-as-login handshake', () => {
  const ctx = { sender: {} as chrome.runtime.MessageSender };
  const call = (method: string, params: Record<string, unknown> = {}) =>
    createRpcHandlers({ db, version: '3.0.0' }).RPC!(
      { type: 'RPC', payload: { method, params } },
      ctx
    );

  beforeEach(async () => {
    await collectorHashStore.remove();
    await collectorIdStore.remove();
    await jwtTokenStore.remove();
    await apiBaseUrlStore.remove();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getCollectorIdentity exposes the public id + enrolled flag, never the key', async () => {
    await collectorHashStore.set('dsp_col_secret');
    await collectorIdStore.set('col-123');
    const res = (await call('getCollectorIdentity')) as {
      collectorId: string | null;
      enrolled: boolean;
    };
    expect(res.collectorId).toBe('col-123');
    expect(res.enrolled).toBe(true);
    // The secret key must never leak through the identity surface.
    expect(JSON.stringify(res)).not.toContain('dsp_col_secret');
  });

  it('getCollectorIdentity reports not-enrolled when no key is stored', async () => {
    const res = (await call('getCollectorIdentity')) as {
      collectorId: string | null;
      enrolled: boolean;
    };
    expect(res.enrolled).toBe(false);
    expect(res.collectorId).toBeNull();
  });

  it('setApiBaseUrl rejects a non-allowlisted host', async () => {
    await expect(call('setApiBaseUrl', { url: 'https://evil.example.com' })).rejects.toThrow(
      /Invalid API base URL/
    );
  });

  it('setApiBaseUrl accepts localhost and enrolls against it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ collector_key: 'dsp_col_new', collector_id: 'col-new', tier: 1 }),
        text: async () => '',
      }))
    );
    const res = (await call('setApiBaseUrl', { url: 'http://localhost:3000' })) as {
      apiBaseUrl: string;
      enrolled: boolean;
      collectorId: string | null;
    };
    expect(res.apiBaseUrl).toBe('http://localhost:3000');
    expect(res.enrolled).toBe(true);
    expect(res.collectorId).toBe('col-new');
    expect(await apiBaseUrlStore.get()).toBe('http://localhost:3000');
  });

  it('getCollectorToken throws when not enrolled', async () => {
    await expect(call('getCollectorToken')).rejects.toThrow(/not enrolled/i);
  });

  it('getCollectorToken exchanges the key and stores the JWT', async () => {
    await collectorHashStore.set('dsp_col_abc');
    await apiBaseUrlStore.set('http://localhost:3000');
    const jwt = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjMSJ9.sig';
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ access_token: jwt, expires_in: 900, collector_id: 'c1', tier: 'free' }),
      text: async () => '',
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = (await call('getCollectorToken')) as { token: string; collectorId: string | null };
    expect(res.token).toBe(jwt);
    expect(res.collectorId).toBe('c1');
    expect(await jwtTokenStore.get()).toBe(jwt);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('http://localhost:3000/v1/collectors/token');
    expect(init.headers).toMatchObject({ 'X-API-Key': 'dsp_col_abc' });
  });
});
