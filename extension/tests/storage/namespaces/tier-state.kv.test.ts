import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  tierStore,
  shieldEnabledStore,
  overlayEnabledStore,
  overlayMinSeverityStore,
} from '../../../src/storage/kv/namespaces/tier-state.kv';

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

describe('tierStore', () => {
  it('set → get round-trips tier 2', async () => {
    await tierStore.set(2);
    expect(await tierStore.get()).toBe(2);
  });
  it('remove → null', async () => {
    await tierStore.set(1);
    await tierStore.remove();
    expect(await tierStore.get()).toBeNull();
  });
  it('invalid tier value returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'tier:current': 99 });
    expect(await tierStore.get()).toBeNull();
  });
});

describe('shieldEnabledStore', () => {
  it('set → get round-trips', async () => {
    await shieldEnabledStore.set(true);
    expect(await shieldEnabledStore.get()).toBe(true);
  });
  it('remove → null', async () => {
    await shieldEnabledStore.set(false);
    await shieldEnabledStore.remove();
    expect(await shieldEnabledStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'tier:shield-enabled': 'yes' });
    expect(await shieldEnabledStore.get()).toBeNull();
  });
});

describe('overlayEnabledStore', () => {
  it('set → get round-trips', async () => {
    await overlayEnabledStore.set(false);
    expect(await overlayEnabledStore.get()).toBe(false);
  });
  it('remove → null', async () => {
    await overlayEnabledStore.set(true);
    await overlayEnabledStore.remove();
    expect(await overlayEnabledStore.get()).toBeNull();
  });
});

describe('overlayMinSeverityStore', () => {
  it('set → get round-trips low', async () => {
    await overlayMinSeverityStore.set('low');
    expect(await overlayMinSeverityStore.get()).toBe('low');
  });
  it('set → get round-trips critical', async () => {
    await overlayMinSeverityStore.set('critical');
    expect(await overlayMinSeverityStore.get()).toBe('critical');
  });
  it('remove → null', async () => {
    await overlayMinSeverityStore.set('high');
    await overlayMinSeverityStore.remove();
    expect(await overlayMinSeverityStore.get()).toBeNull();
  });
  it('invalid severity returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'tier:overlay-min-severity': 'extreme' });
    expect(await overlayMinSeverityStore.get()).toBeNull();
  });
});
