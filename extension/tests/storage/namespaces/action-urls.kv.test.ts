import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { actionUrlStore } from '../../../src/storage/kv/namespaces/action-urls.kv';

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

describe('actionUrlStore', () => {
  const notifId = 'shield_entity123_1717360000000';
  const entry = { url: '/dashboard/alerts/entity123', created: 1717360000000 };

  it('get returns null on missing key', async () => {
    const store = actionUrlStore(notifId);
    expect(await store.get()).toBeNull();
  });

  it('set → get round-trips entry', async () => {
    const store = actionUrlStore(notifId);
    await store.set(entry);
    expect(await store.get()).toEqual(entry);
  });

  it('remove → null', async () => {
    const store = actionUrlStore(notifId);
    await store.set(entry);
    await store.remove();
    expect(await store.get()).toBeNull();
  });

  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    const key = `notif:action-url:${notifId}`;
    chrome.storage.local.get.mockResolvedValueOnce({ [key]: 'legacy-string-url' });
    const store = actionUrlStore(notifId);
    expect(await store.get()).toBeNull();
  });

  it('stores under per-notification key', async () => {
    const storeA = actionUrlStore('shield_aaa_1');
    const storeB = actionUrlStore('shield_bbb_2');
    await storeA.set({ url: '/a', created: 1 });
    await storeB.set({ url: '/b', created: 2 });
    expect(await storeA.get()).toEqual({ url: '/a', created: 1 });
    expect(await storeB.get()).toEqual({ url: '/b', created: 2 });
    expect(storeA.key).toBe('notif:action-url:shield_aaa_1');
    expect(storeB.key).toBe('notif:action-url:shield_bbb_2');
  });
});
