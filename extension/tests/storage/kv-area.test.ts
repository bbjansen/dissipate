/* eslint-disable max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { localKv } from '../../src/storage/kv/local-area';
import { sessionKv } from '../../src/storage/kv/session-area';

// Minimal chrome.storage mock with onChanged support for this test suite.
// The global setup.ts provides chrome.storage.local/session but no onChanged;
// we augment the global here.

type ChangeListener = (
  changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
  area: string
) => void;

function makeTestStorage() {
  const listeners = new Set<ChangeListener>();

  function fireChange(area: string, key: string, oldValue: unknown, newValue: unknown) {
    for (const l of listeners) {
      l({ [key]: { oldValue, newValue } }, area);
    }
  }

  function makeArea(areaName: string) {
    const backing = new Map<string, unknown>();
    return {
      get: vi.fn(async (key: string) => {
        const result: Record<string, unknown> = {};
        result[key] = backing.get(key);
        return result;
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) {
          const old = backing.get(k);
          backing.set(k, v);
          fireChange(areaName, k, old, v);
        }
      }),
      remove: vi.fn(async (key: string) => {
        const old = backing.get(key);
        backing.delete(key);
        fireChange(areaName, key, old, undefined);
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

let chromeMock: ReturnType<typeof makeTestStorage>;

beforeEach(() => {
  chromeMock = makeTestStorage();
  (globalThis as Record<string, unknown>).chrome = {
    ...(((globalThis as Record<string, unknown>).chrome as Record<string, unknown>) ?? {}),
    storage: chromeMock,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

const StringSchema = z.object({ name: z.string(), count: z.number() });
type Entry = z.infer<typeof StringSchema>;

// ─── local-area tests ───────────────────────────────────────────────────────

describe('localKv', () => {
  const store = () => localKv<Entry>('test:local', StringSchema);

  it('get returns null on missing key', async () => {
    const s = store();
    const result = await s.get();
    expect(result).toBeNull();
  });

  it('set then get round-trips a valid value', async () => {
    const s = store();
    await s.set({ name: 'alice', count: 3 });
    const result = await s.get();
    expect(result).toEqual({ name: 'alice', count: 3 });
  });

  it('remove → get returns null', async () => {
    const s = store();
    await s.set({ name: 'bob', count: 1 });
    await s.remove();
    const result = await s.get();
    expect(result).toBeNull();
  });

  it('schema-invalid stored value returns null on get (does not throw)', async () => {
    // Directly inject an invalid value into the backing store
    chromeMock.local.get.mockResolvedValueOnce({ 'test:local': { wrong: true } });
    const s = store();
    const result = await s.get();
    expect(result).toBeNull();
  });

  it('onChange fires with next and prev values', async () => {
    const s = store();
    const cb = vi.fn();
    const unsub = s.onChange(cb);

    await s.set({ name: 'charlie', count: 2 });
    expect(cb).toHaveBeenCalledWith({ name: 'charlie', count: 2 }, null);

    const prevValue = { name: 'charlie', count: 2 };
    await s.set({ name: 'delta', count: 5 });
    expect(cb).toHaveBeenCalledWith({ name: 'delta', count: 5 }, prevValue);

    unsub();
    // After unsub, no more calls
    await s.set({ name: 'echo', count: 9 });
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('onChange does not fire for different keys', async () => {
    const s = store();
    const other = localKv<Entry>('test:other', StringSchema);
    const cb = vi.fn();
    s.onChange(cb);

    await other.set({ name: 'x', count: 0 });
    expect(cb).not.toHaveBeenCalled();
  });
});

// ─── session-area tests ──────────────────────────────────────────────────────

describe('sessionKv', () => {
  const store = () => sessionKv<Entry>('test:session', StringSchema);

  it('get returns null on missing key', async () => {
    const s = store();
    const result = await s.get();
    expect(result).toBeNull();
  });

  it('set then get round-trips a valid value', async () => {
    const s = store();
    await s.set({ name: 'session-alice', count: 7 });
    const result = await s.get();
    expect(result).toEqual({ name: 'session-alice', count: 7 });
  });

  it('remove → get returns null', async () => {
    const s = store();
    await s.set({ name: 'session-bob', count: 4 });
    await s.remove();
    const result = await s.get();
    expect(result).toBeNull();
  });

  it('schema-invalid stored value returns null on get (does not throw)', async () => {
    chromeMock.session.get.mockResolvedValueOnce({ 'test:session': 'not-an-object' });
    const s = store();
    const result = await s.get();
    expect(result).toBeNull();
  });

  it('onChange fires only for session area', async () => {
    const s = store();
    const cb = vi.fn();
    s.onChange(cb);

    // Local area change should not trigger session listener
    await chromeMock.local.set({ 'test:session': { name: 'local', count: 1 } });
    expect(cb).not.toHaveBeenCalled();

    await s.set({ name: 'session-value', count: 2 });
    expect(cb).toHaveBeenCalledWith({ name: 'session-value', count: 2 }, null);
  });
});
