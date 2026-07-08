import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ensureCollectorEnrolled, getCollectorHash } from '../../../src/modules/config/collector';
import { collectorHashStore } from '../../../src/storage/kv/namespaces/auth-keys.kv';
import { tierStore } from '../../../src/storage/kv/namespaces/tier-state.kv';

function mockFetch(status: number, body: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(typeof body === 'string' ? body : JSON.stringify(body)),
    json: vi.fn().mockResolvedValue(body),
  });
  (globalThis as Record<string, unknown>).fetch = fetchMock;
  return fetchMock;
}

const OPTS = { apiBaseUrl: 'http://localhost:8787', extensionVersion: '0.2.0' };

beforeEach(async () => {
  await collectorHashStore.remove();
  await tierStore.remove();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ensureCollectorEnrolled', () => {
  it('enrolls, stores the collector_key and applies the tier', async () => {
    const fetchMock = mockFetch(200, {
      collector_key: 'ck_live_abc123',
      collector_id: 'col-1',
      tier: 2,
    });

    const result = await ensureCollectorEnrolled(OPTS);

    expect(result.enrolled).toBe(true);
    expect(result.collectorHash).toBe('ck_live_abc123');
    expect(result.tier).toBe(2);
    // Persisted for the X-API-Key path.
    expect(await collectorHashStore.get()).toBe('ck_live_abc123');
    expect(await tierStore.get()).toBe(2);

    // POSTs to the enroll endpoint with the version in the body.
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:8787/v1/collectors/enroll');
    const sent = JSON.parse(options.body as string) as { extension_version: string };
    expect(sent.extension_version).toBe('0.2.0');
  });

  it('is idempotent — does not re-enroll when a key already exists', async () => {
    await collectorHashStore.set('existing-key');
    const fetchMock = mockFetch(200, { collector_key: 'new-key', tier: 3 });

    const result = await ensureCollectorEnrolled(OPTS);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.enrolled).toBe(false);
    expect(result.collectorHash).toBe('existing-key');
    expect(await collectorHashStore.get()).toBe('existing-key');
  });

  it('does not store anything on a non-2xx response', async () => {
    mockFetch(500, 'boom');
    const result = await ensureCollectorEnrolled(OPTS);
    expect(result.enrolled).toBe(false);
    expect(result.collectorHash).toBeNull();
    expect(await collectorHashStore.get()).toBeNull();
  });

  it('does not crash on a network error', async () => {
    (globalThis as Record<string, unknown>).fetch = vi.fn().mockRejectedValue(new Error('offline'));
    const result = await ensureCollectorEnrolled(OPTS);
    expect(result.enrolled).toBe(false);
    expect(result.collectorHash).toBeNull();
  });

  it('rejects a response missing collector_key', async () => {
    mockFetch(200, { collector_id: 'col-1', tier: 2 });
    const result = await ensureCollectorEnrolled(OPTS);
    expect(result.enrolled).toBe(false);
    expect(await collectorHashStore.get()).toBeNull();
  });

  it('getCollectorHash reflects the stored key', async () => {
    expect(await getCollectorHash()).toBeNull();
    await collectorHashStore.set('k');
    expect(await getCollectorHash()).toBe('k');
  });
});
