import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchScores, uploadJob } from '../../../src/modules/sync/api-client';
import type { UploadJob } from '../../../src/modules/sync/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeJob(batch: Record<string, unknown>[] = []): UploadJob {
  return {
    batch,
    enqueuedAt: '2026-06-02T12:00:00.000Z',
    attempts: 0,
  };
}

type FetchMock = ReturnType<typeof vi.fn>;

function setupConfig(
  overrides: {
    apiBaseUrl?: string;
    collectorHash?: string | null;
    tier?: number;
  } = {}
) {
  const config = {
    apiBaseUrl: 'https://api.dissipate.io',
    collectorHash: 'test-collector-hash',
    tier: 2,
    ...overrides,
  };
  // Mock chrome.runtime.sendMessage to return the config
  const existingChrome = (globalThis as Record<string, unknown>)['chrome'] as
    | Record<string, unknown>
    | undefined;
  (globalThis as Record<string, unknown>)['chrome'] = {
    ...(existingChrome ?? {}),
    runtime: {
      sendMessage: vi.fn().mockResolvedValue(config),
      id: 'test-extension-id',
    },
  };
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
  beforeEach(() => {
    setupConfig();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns ok:true on 200', async () => {
    mockFetch(200);
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(true);
  });

  it('sends the batch as JSON in the request body', async () => {
    const fetchMock = mockFetch(200);
    const batch = [{ id: 'obs-1', platform: 'x_twitter' }];
    await uploadJob(makeJob(batch));
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string) as { observations: unknown };
    expect(body.observations).toEqual(batch);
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
    setupConfig({ apiBaseUrl: '' });
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/base URL/i);
  });

  it('returns ok:false when collectorHash is missing', async () => {
    setupConfig({ collectorHash: null });
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/collector hash/i);
  });

  it('returns ok:false when tier is 1', async () => {
    setupConfig({ tier: 1 });
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/tier/i);
  });

  it('handles GET_CONFIG failure gracefully', async () => {
    (globalThis as Record<string, unknown>).chrome = {
      runtime: {
        sendMessage: vi.fn().mockRejectedValue(new Error('runtime error')),
        id: 'test-id',
      },
    };
    const result = await uploadJob(makeJob([{ id: 'obs-1' }]));
    expect(result.ok).toBe(false);
  });
});

describe('ApiClient.fetchScores', () => {
  beforeEach(() => {
    setupConfig();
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
    setupConfig({ tier: 1 });
    const result = await fetchScores(['alice']);
    expect(result).toBeNull();
  });
});
