import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchScores, uploadJob } from '../../../src/modules/sync/api-client';
import type { UploadJob } from '../../../src/modules/sync/types';
import {
  apiBaseUrlStore,
  collectorHashStore,
} from '../../../src/storage/kv/namespaces/auth-keys.kv';
import { tierStore } from '../../../src/storage/kv/namespaces/tier-state.kv';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeJob(batch: Record<string, unknown>[] = []): UploadJob {
  return {
    batch,
    enqueuedAt: '2026-06-02T12:00:00.000Z',
    attempts: 0,
  };
}

type FetchMock = ReturnType<typeof vi.fn>;

async function clearConfig(): Promise<void> {
  await apiBaseUrlStore.remove();
  await collectorHashStore.remove();
  await tierStore.remove();
}

// api-client now reads config directly from the typed KV stores (no
// GET_CONFIG self-message), so seed the stores instead of mocking sendMessage.
async function setupConfig(
  overrides: {
    apiBaseUrl?: string;
    collectorHash?: string | null;
    tier?: 1 | 2 | 3;
  } = {}
) {
  const config = {
    apiBaseUrl: 'https://api.dissipate.com',
    collectorHash: 'test-collector-hash' as string | null,
    tier: 2 as 1 | 2 | 3,
    ...overrides,
  };
  await clearConfig();
  if (config.apiBaseUrl) await apiBaseUrlStore.set(config.apiBaseUrl);
  if (config.collectorHash) await collectorHashStore.set(config.collectorHash);
  await tierStore.set(config.tier);
  return config;
}

function mockFetch(status: number, body: unknown = {}): FetchMock {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(JSON.stringify(body)),
    json: vi.fn().mockResolvedValue(body),
  });
  (globalThis as Record<string, unknown>).fetch = fetchMock;
  return fetchMock;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('ApiClient.uploadJob', () => {
  beforeEach(async () => {
    await setupConfig();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns ok:true on 200', async () => {
    mockFetch(200);
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(true);
  });

  it('projects each item to the DTO wire shape, excluding local-only fields', async () => {
    const fetchMock = mockFetch(200);
    // A StoredObservation-shaped item, including local-only fields that must NOT
    // be uploaded (privacy projection).
    const batch = [
      {
        platform: 'x_twitter',
        platform_post_id: 'a'.repeat(64),
        platform_author_id: 'b'.repeat(64),
        observed_at: '2026-07-10T12:00:00Z',
        obs_type: 'post',
        dp_epsilon: 1.0,
        urls: [],
        reply_to_id: null,
        // local-only — must be stripped
        media_urls: ['https://example.com/x.jpg'],
        location: 'Berlin',
        bot_score: 0.9,
        session_id: 'sess-1',
      },
    ];
    await uploadJob(makeJob(batch));
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string) as { observations: Record<string, unknown>[] };
    const item = body.observations[0]!;
    expect(item.platform_post_id).toBe('a'.repeat(64));
    expect(item.dp_epsilon).toBe(1.0);
    // Local-only fields are never uploaded.
    expect(item).not.toHaveProperty('media_urls');
    expect(item).not.toHaveProperty('location');
    expect(item).not.toHaveProperty('bot_score');
    expect(item).not.toHaveProperty('session_id');
  });

  it('sends X-API-Key header', async () => {
    const fetchMock = mockFetch(200);
    await uploadJob(makeJob([{ id: 'obs-1' }]));
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((options.headers as Record<string, string>)['X-API-Key']).toBe('test-collector-hash');
  });

  it('returns ok:false for 401 without rethrowing', async () => {
    mockFetch(401, 'Unauthorized');
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/401/);
  });

  it('returns ok:false for 403', async () => {
    mockFetch(403, 'Forbidden');
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/403/);
  });

  it('returns ok:false for 500 server error', async () => {
    mockFetch(500, 'Internal Server Error');
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/500/);
  });

  it('returns ok:false on network error', async () => {
    (globalThis as Record<string, unknown>).fetch = vi
      .fn()
      .mockRejectedValue(new Error('network unreachable'));
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/network/i);
  });

  it('returns ok:false when apiBaseUrl is missing', async () => {
    await setupConfig({ apiBaseUrl: '' });
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/base URL/i);
  });

  it('returns ok:false when collectorHash is missing', async () => {
    await setupConfig({ collectorHash: null });
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/collector hash/i);
  });

  it('returns ok:false when tier is 1', async () => {
    await setupConfig({ tier: 1 });
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/tier/i);
  });

  it('bails gracefully when no config is stored', async () => {
    await clearConfig();
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
  });
});

describe('ApiClient.fetchScores', () => {
  beforeEach(async () => {
    await setupConfig();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns a Map of handle→score on 200', async () => {
    mockFetch(200, {
      scores: {
        alice: { automation_score: 0.8, coordination_score: 0.5, flagged: true, severity: 'high' },
      },
    });
    const result = await fetchScores(['alice']);
    expect(result).not.toBeNull();
    expect(result?.get('alice')?.automation_score).toBe(0.8);
  });

  it('returns null on non-200', async () => {
    mockFetch(404);
    const result = await fetchScores(['alice']);
    expect(result).toBeNull();
  });

  it('returns null on network error', async () => {
    (globalThis as Record<string, unknown>).fetch = vi.fn().mockRejectedValue(new Error('offline'));
    const result = await fetchScores(['alice']);
    expect(result).toBeNull();
  });

  it('returns null when tier < 2', async () => {
    await setupConfig({ tier: 1 });
    const result = await fetchScores(['alice']);
    expect(result).toBeNull();
  });
});
