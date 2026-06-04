import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  hmacKeyBytesStore,
  collectorHashStore,
  apiBaseUrlStore,
  wsGatewayUrlStore,
  jwtTokenStore,
} from '../../../src/storage/kv/namespaces/auth-keys.kv';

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

// ─── hmacKeyBytesStore ────────────────────────────────────────────────────────
describe('hmacKeyBytesStore', () => {
  it('set → get round-trips valid byte array', async () => {
    await hmacKeyBytesStore.set([1, 2, 3, 255]);
    expect(await hmacKeyBytesStore.get()).toEqual([1, 2, 3, 255]);
  });
  it('remove → get returns null', async () => {
    await hmacKeyBytesStore.set([0]);
    await hmacKeyBytesStore.remove();
    expect(await hmacKeyBytesStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'config:hmac-key-bytes': 'not-an-array' });
    expect(await hmacKeyBytesStore.get()).toBeNull();
  });
});

// ─── collectorHashStore ───────────────────────────────────────────────────────
describe('collectorHashStore', () => {
  it('set → get round-trips', async () => {
    await collectorHashStore.set('abc123');
    expect(await collectorHashStore.get()).toBe('abc123');
  });
  it('remove → null', async () => {
    await collectorHashStore.set('x');
    await collectorHashStore.remove();
    expect(await collectorHashStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'config:collector-hash': 42 });
    expect(await collectorHashStore.get()).toBeNull();
  });
});

// ─── apiBaseUrlStore ──────────────────────────────────────────────────────────
describe('apiBaseUrlStore', () => {
  it('set → get round-trips valid URL', async () => {
    await apiBaseUrlStore.set('https://api.example.com');
    expect(await apiBaseUrlStore.get()).toBe('https://api.example.com');
  });
  it('invalid URL in storage returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'config:api-base-url': 'not-a-url' });
    expect(await apiBaseUrlStore.get()).toBeNull();
  });
});

// ─── wsGatewayUrlStore ────────────────────────────────────────────────────────
describe('wsGatewayUrlStore', () => {
  it('set → get round-trips wss URL', async () => {
    await wsGatewayUrlStore.set('wss://gateway.example.com');
    expect(await wsGatewayUrlStore.get()).toBe('wss://gateway.example.com');
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { local: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.local.get.mockResolvedValueOnce({ 'config:ws-gateway-url': 'https://not-ws' });
    expect(await wsGatewayUrlStore.get()).toBeNull();
  });
});

// ─── jwtTokenStore (session) ──────────────────────────────────────────────────
describe('jwtTokenStore', () => {
  it('set → get round-trips JWT string', async () => {
    await jwtTokenStore.set('header.payload.sig');
    expect(await jwtTokenStore.get()).toBe('header.payload.sig');
  });
  it('remove → null', async () => {
    await jwtTokenStore.set('tok');
    await jwtTokenStore.remove();
    expect(await jwtTokenStore.get()).toBeNull();
  });
  it('invalid shape returns null', async () => {
    const chrome = (globalThis as Record<string, unknown>).chrome as {
      storage: { session: { get: ReturnType<typeof vi.fn> } };
    };
    chrome.storage.session.get.mockResolvedValueOnce({ 'config:jwt-token': null });
    expect(await jwtTokenStore.get()).toBeNull();
  });
});
