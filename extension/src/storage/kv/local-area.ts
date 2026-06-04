import type { z } from 'zod';

import type { KVStore } from './kv.contract';

/**
 * Returns the total bytes used by chrome.storage.local.
 * This is a metadata query (not a typed value read) and has no KV-namespace
 * equivalent, so it lives here in the storage layer as a typed helper.
 * Returns 0 on any error (non-critical diagnostic value).
 */
export async function localKvBytesInUse(): Promise<number> {
  try {
    return await new Promise<number>((resolve) => {
      chrome.storage.local.getBytesInUse(null, resolve);
    });
  } catch {
    return 0;
  }
}

export const localKv = <T>(key: string, schema: z.ZodType<T>): KVStore<T> => ({
  key,
  async get() {
    const raw = await chrome.storage.local.get(key);
    const value = raw[key];
    if (value === undefined) return null;
    const parsed = schema.safeParse(value);
    return parsed.success ? parsed.data : null;
  },
  async set(value) {
    schema.parse(value);
    await chrome.storage.local.set({ [key]: value });
  },
  async remove() {
    await chrome.storage.local.remove(key);
  },
  onChange(cb) {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName !== 'local' || !(key in changes)) return;
      const { newValue, oldValue } = changes[key]!;
      const next = newValue === undefined ? null : (schema.safeParse(newValue).data ?? null);
      const prev = oldValue === undefined ? null : (schema.safeParse(oldValue).data ?? null);
      cb(next, prev);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  },
});
