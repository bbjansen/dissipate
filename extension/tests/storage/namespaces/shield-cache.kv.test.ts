import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  flaggedAccountsStore,
  cacheLastSyncStore,
  type FlaggedAccountCache,
} from '../../../src/storage/kv/namespaces/shield-cache.kv';

type ChangeListener = (
  changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
  area: string
) => void;

function makeStorage() {
  const listeners = new Set<ChangeListener>();
  function makeArea(areaName: string) {
    const backing = new Map<string, unknown>();
    return {
      get: vi.fn(async (key: string) => ({ [key]: backing.get(key) })),
      set: vi.fn(async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) {
          const old = backing.get(k);
          backing.set(k, v);
          for (const l of listeners) l({ [k]: { oldValue: old, newValue: v } }, areaName);
        }
      }),
      remove: vi.fn(async (key: string) => {
        const old = backing.get(key);
        backing.delete(key);
        for (const l of listeners) l({ [key]: { oldValue: old, newValue: undefined } }, areaName);
      }),
    };
  }
  return {
    local: makeArea('local'),
    session: makeArea('session'),
    onChanged: {
      addListener: vi.fn((l: ChangeListener) => listeners.add(l)),
      removeListener: vi.fn((l: ChangeListener) => listeners.delete(l)),
    },
  };
}

beforeEach(() => {
  (globalThis as Record<string, unknown>).chrome = {
    ...(((globalThis as Record<string, unknown>).chrome as Record<string, unknown>) ?? {}),
    storage: makeStorage(),
  };
});
afterEach(() => vi.restoreAllMocks());

const sampleCache: FlaggedAccountCache = {
  alice: { s: 'high', a: 0.8, c: 0.6, r: 'coordinated', cam: ['camp-1'] },
  bob: { s: 'critical', a: 0.95, c: 0.9, r: 'bot', cam: [] },
};

describe('flaggedAccountsStore', () => {
  it('get returns null on missing key', async () => {
    expect(await flaggedAccountsStore.get()).toBeNull();
  });
  it('set → get round-trips cache', async () => {
    await flaggedAccountsStore.set(sampleCache);
    expect(await flaggedAccountsStore.get()).toEqual(sampleCache);
  });
  it('remove → null', async () => {
    await flaggedAccountsStore.set(sampleCache);
    await flaggedAccountsStore.remove();
    expect(await flaggedAccountsStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'shield:cache': { alice: 'not-an-entry' } });
    expect(await flaggedAccountsStore.get()).toBeNull();
  });
});

describe('cacheLastSyncStore', () => {
  it('get returns null on missing key', async () => {
    expect(await cacheLastSyncStore.get()).toBeNull();
  });
  it('set → get round-trips ISO timestamp', async () => {
    const ts = '2026-06-02T20:00:00.000Z';
    await cacheLastSyncStore.set(ts);
    expect(await cacheLastSyncStore.get()).toBe(ts);
  });
  it('remove → null', async () => {
    await cacheLastSyncStore.set('2026-01-01T00:00:00.000Z');
    await cacheLastSyncStore.remove();
    expect(await cacheLastSyncStore.get()).toBeNull();
  });
  it('invalid timestamp returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'shield:cache-last-sync': 'not-a-date' });
    expect(await cacheLastSyncStore.get()).toBeNull();
  });
});
