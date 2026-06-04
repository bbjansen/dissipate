import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  broadcastStore,
  filterRulesStore,
  notificationSettingsStore,
  type FilterRules,
} from '../../../src/storage/kv/namespaces/notifications.kv';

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

describe('broadcastStore', () => {
  it('get returns null on missing key', async () => {
    expect(await broadcastStore.get()).toBeNull();
  });
  it('set → get round-trips broadcast', async () => {
    const msg = { type: 'dissipate:shield-alert', ts: 1000, alert: { severity: 'high' } };
    await broadcastStore.set(msg);
    expect(await broadcastStore.get()).toEqual(msg);
  });
  it('remove → null', async () => {
    await broadcastStore.set({ type: 'x', ts: 1 });
    await broadcastStore.remove();
    expect(await broadcastStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'notifications:broadcast': 'bad' });
    expect(await broadcastStore.get()).toBeNull();
  });
});

describe('filterRulesStore', () => {
  const rules: FilterRules = [
    {
      id: 'r1',
      type: 'automation_score',
      operator: '>',
      value: '0.8',
      action: 'flag',
      enabled: true,
    },
  ];

  it('get returns null on missing key', async () => {
    expect(await filterRulesStore.get()).toBeNull();
  });
  it('set → get round-trips rules', async () => {
    await filterRulesStore.set(rules);
    expect(await filterRulesStore.get()).toEqual(rules);
  });
  it('remove → null', async () => {
    await filterRulesStore.set(rules);
    await filterRulesStore.remove();
    expect(await filterRulesStore.get()).toBeNull();
  });
  it('invalid rule shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({
      'notifications:filter-rules': [{ broken: true }],
    });
    expect(await filterRulesStore.get()).toBeNull();
  });
});

describe('notificationSettingsStore', () => {
  it('get returns null on missing key', async () => {
    expect(await notificationSettingsStore.get()).toBeNull();
  });
  it('set → get round-trips arbitrary object', async () => {
    const settings = { sound: true, badgeCount: 5 };
    await notificationSettingsStore.set(settings);
    expect(await notificationSettingsStore.get()).toEqual(settings);
  });
  it('remove → null', async () => {
    await notificationSettingsStore.set({ x: 1 });
    await notificationSettingsStore.remove();
    expect(await notificationSettingsStore.get()).toBeNull();
  });
});
