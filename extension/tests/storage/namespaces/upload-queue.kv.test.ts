import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  uploadQueueStore,
  type UploadQueue,
} from '../../../src/storage/kv/namespaces/upload-queue.kv';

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

const sampleQueue: UploadQueue = [
  [
    { post_id_hash: 'abc', author_id_hash: 'def', platform: 'x_twitter' },
    { post_id_hash: 'ghi', author_id_hash: 'jkl', platform: 'x_twitter' },
  ],
  [{ post_id_hash: 'mno', author_id_hash: 'pqr', platform: 'x_twitter' }],
];

describe('uploadQueueStore', () => {
  it('get returns null on missing key', async () => {
    expect(await uploadQueueStore.get()).toBeNull();
  });
  it('set → get round-trips queue', async () => {
    await uploadQueueStore.set(sampleQueue);
    expect(await uploadQueueStore.get()).toEqual(sampleQueue);
  });
  it('set empty queue', async () => {
    await uploadQueueStore.set([]);
    expect(await uploadQueueStore.get()).toEqual([]);
  });
  it('remove → null', async () => {
    await uploadQueueStore.set(sampleQueue);
    await uploadQueueStore.remove();
    expect(await uploadQueueStore.get()).toBeNull();
  });
  it('invalid shape (not array) returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'sync:upload-queue': 'invalid' });
    expect(await uploadQueueStore.get()).toBeNull();
  });
});
