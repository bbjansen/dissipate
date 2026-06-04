import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  shieldScoreSyncTimestampStore,
  auditSyncTimestampStore,
  lastSyncTimeStore,
  pendingSyncStore,
  lastUploadErrorStore,
} from '../../../src/storage/kv/namespaces/sync-timestamps.kv';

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

const TS = '2026-06-02T20:00:00.000Z';

describe('shieldScoreSyncTimestampStore', () => {
  it('get returns null on missing key', async () => {
    expect(await shieldScoreSyncTimestampStore.get()).toBeNull();
  });
  it('set → get round-trips ISO timestamp', async () => {
    await shieldScoreSyncTimestampStore.set(TS);
    expect(await shieldScoreSyncTimestampStore.get()).toBe(TS);
  });
  it('set null → get null', async () => {
    await shieldScoreSyncTimestampStore.set(null);
    expect(await shieldScoreSyncTimestampStore.get()).toBeNull();
  });
  it('remove → null', async () => {
    await shieldScoreSyncTimestampStore.set(TS);
    await shieldScoreSyncTimestampStore.remove();
    expect(await shieldScoreSyncTimestampStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'sync:shield-score-last-sync': 42 });
    expect(await shieldScoreSyncTimestampStore.get()).toBeNull();
  });
});

describe('auditSyncTimestampStore', () => {
  it('get returns null on missing key', async () => {
    expect(await auditSyncTimestampStore.get()).toBeNull();
  });
  it('set → get round-trips', async () => {
    await auditSyncTimestampStore.set(TS);
    expect(await auditSyncTimestampStore.get()).toBe(TS);
  });
  it('remove → null', async () => {
    await auditSyncTimestampStore.set(TS);
    await auditSyncTimestampStore.remove();
    expect(await auditSyncTimestampStore.get()).toBeNull();
  });
});

describe('lastSyncTimeStore', () => {
  it('get returns null on missing key', async () => {
    expect(await lastSyncTimeStore.get()).toBeNull();
  });
  it('set → get round-trips timestamp', async () => {
    await lastSyncTimeStore.set(TS);
    expect(await lastSyncTimeStore.get()).toBe(TS);
  });
  it('set null → null', async () => {
    await lastSyncTimeStore.set(null);
    expect(await lastSyncTimeStore.get()).toBeNull();
  });
  it('remove → null', async () => {
    await lastSyncTimeStore.set(TS);
    await lastSyncTimeStore.remove();
    expect(await lastSyncTimeStore.get()).toBeNull();
  });
});

describe('pendingSyncStore', () => {
  it('get returns null on missing key', async () => {
    expect(await pendingSyncStore.get()).toBeNull();
  });
  it('set → get round-trips count', async () => {
    await pendingSyncStore.set(42);
    expect(await pendingSyncStore.get()).toBe(42);
  });
  it('remove → null', async () => {
    await pendingSyncStore.set(0);
    await pendingSyncStore.remove();
    expect(await pendingSyncStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'sync:pending-count': 'many' });
    expect(await pendingSyncStore.get()).toBeNull();
  });
});

describe('lastUploadErrorStore', () => {
  it('get returns null on missing key', async () => {
    expect(await lastUploadErrorStore.get()).toBeNull();
  });
  it('set → get round-trips error string', async () => {
    const err = '2026-06-02T20:00:00.000Z -- Network error: timeout';
    await lastUploadErrorStore.set(err);
    expect(await lastUploadErrorStore.get()).toBe(err);
  });
  it('set null → null', async () => {
    await lastUploadErrorStore.set(null);
    expect(await lastUploadErrorStore.get()).toBeNull();
  });
  it('remove → null', async () => {
    await lastUploadErrorStore.set('some error');
    await lastUploadErrorStore.remove();
    expect(await lastUploadErrorStore.get()).toBeNull();
  });
});
