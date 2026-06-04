import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handleMappingsStore } from '../../../src/storage/kv/namespaces/handle-mappings.kv';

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

describe('handleMappingsStore', () => {
  const mapping = { abc123def456: 'alice', deadbeef1234: 'bob' };

  it('get returns null on missing key', async () => {
    expect(await handleMappingsStore.get()).toBeNull();
  });
  it('set → get round-trips mapping object', async () => {
    await handleMappingsStore.set(mapping);
    expect(await handleMappingsStore.get()).toEqual(mapping);
  });
  it('remove → null', async () => {
    await handleMappingsStore.set(mapping);
    await handleMappingsStore.remove();
    expect(await handleMappingsStore.get()).toBeNull();
  });
  it('invalid shape (non-object) returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'shield:hash-to-handle': ['array'] });
    expect(await handleMappingsStore.get()).toBeNull();
  });
});
