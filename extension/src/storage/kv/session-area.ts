import type { z } from 'zod';

import type { KVStore } from './kv.contract';

export const sessionKv = <T>(key: string, schema: z.ZodType<T>): KVStore<T> => ({
  key,
  async get() {
    const raw = await chrome.storage.session.get(key);
    const value = raw[key];
    if (value === undefined) return null;
    const parsed = schema.safeParse(value);
    return parsed.success ? parsed.data : null;
  },
  async set(value) {
    schema.parse(value);
    await chrome.storage.session.set({ [key]: value });
  },
  async remove() {
    await chrome.storage.session.remove(key);
  },
  onChange(cb) {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName !== 'session' || !(key in changes)) return;
      const { newValue, oldValue } = changes[key]!;
      const next = newValue === undefined ? null : (schema.safeParse(newValue).data ?? null);
      const prev = oldValue === undefined ? null : (schema.safeParse(oldValue).data ?? null);
      cb(next, prev);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  },
});
