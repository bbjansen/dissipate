import { describe, it, expect, vi, beforeEach } from 'vitest';
import { routeMessage } from '../src/background/message-router';
import { clearInstallationHmacKey } from '../src/shared/crypto/key-store';

// Stub ensureHmacKey for tests — observation handler invokes it on cache miss.
const ensureHmacKey = vi.fn().mockResolvedValue(undefined);

const INTERNAL_SENDER: chrome.runtime.MessageSender = {
  id: 'dissipate-test-extension-id',
};

const CONTENT_SCRIPT_SENDER: chrome.runtime.MessageSender = {
  id: 'dissipate-test-extension-id',
  tab: { id: 42 } as chrome.tabs.Tab,
  url: 'https://x.com/some-victim',
};

const FOREIGN_SENDER: chrome.runtime.MessageSender = {
  id: 'totally-different-extension-id',
};

function makeRs256Jwt(): string {
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    .replace(/=+$/u, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const body = btoa(JSON.stringify({ sub: 'tester' })).replace(/=+$/u, '');
  const sig = 'C'.repeat(40);
  return `${header}.${body}.${sig}`;
}

describe('routeMessage', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearInstallationHmacKey();
    // chrome.storage.local stub from tests/setup.ts is per-process and
    // accumulates state across tests. Clear the legacy HMAC-bytes entry so
    // OBSERVATION_BATCH cases that expect "no key" still observe that.
    await new Promise<void>((resolve) =>
      chrome.storage.local.set({ dissipate_hmac_key_bytes: undefined }, () => resolve()),
    );
  });

  it('returns handled=false for unrecognised message type (internal)', async () => {
    const result = await routeMessage(
      { type: 'DOES_NOT_EXIST', payload: null },
      ensureHmacKey,
      INTERNAL_SENDER,
    );
    expect(result.handled).toBe(false);
  });

  it('returns handled=true for SELECTOR_VALIDATION from a content script', async () => {
    const result = await routeMessage(
      { type: 'SELECTOR_VALIDATION', payload: {} },
      ensureHmacKey,
      CONTENT_SCRIPT_SENDER,
    );
    expect(result.handled).toBe(true);
  });

  it('rejects SET_API_BASE_URL from a content script', async () => {
    const result = await routeMessage(
      { type: 'SET_API_BASE_URL', payload: 'https://api.dissipate.app' },
      ensureHmacKey,
      CONTENT_SCRIPT_SENDER,
    );
    expect(result.handled).toBe(false);
    expect(result.error).toMatch(/privileged message SET_API_BASE_URL rejected/);
  });

  it('rejects SET_JWT_TOKEN from a content script', async () => {
    const result = await routeMessage(
      { type: 'SET_JWT_TOKEN', payload: makeRs256Jwt() },
      ensureHmacKey,
      CONTENT_SCRIPT_SENDER,
    );
    expect(result.handled).toBe(false);
    expect(result.error).toMatch(/privileged message SET_JWT_TOKEN rejected/);
  });

  it('rejects privileged messages from a foreign extension id', async () => {
    const result = await routeMessage(
      { type: 'SET_API_BASE_URL', payload: 'https://api.dissipate.app' },
      ensureHmacKey,
      FOREIGN_SENDER,
    );
    expect(result.handled).toBe(false);
    expect(result.error).toMatch(/external/);
  });

  it('accepts SET_API_BASE_URL from an internal sender for an allowlisted host', async () => {
    const result = await routeMessage(
      { type: 'SET_API_BASE_URL', payload: 'https://api.dissipate.app/' },
      ensureHmacKey,
      INTERNAL_SENDER,
    );
    expect(result.handled).toBe(true);
  });

  it('rejects SET_API_BASE_URL pointing at an attacker host even from internal sender', async () => {
    await expect(
      routeMessage(
        { type: 'SET_API_BASE_URL', payload: 'https://evil.example.com' },
        ensureHmacKey,
        INTERNAL_SENDER,
      ),
    ).resolves.toMatchObject({ handled: false });
  });

  it('accepts SET_JWT_TOKEN from internal sender for an RS256 token', async () => {
    const result = await routeMessage(
      { type: 'SET_JWT_TOKEN', payload: makeRs256Jwt() },
      ensureHmacKey,
      INTERNAL_SENDER,
    );
    expect(result.handled).toBe(true);
  });

  it('rejects a malformed envelope', async () => {
    const result = await routeMessage(
      { type: 123 as unknown as string, payload: {} },
      ensureHmacKey,
      INTERNAL_SENDER,
    );
    expect(result.handled).toBe(false);
    expect(result.error).toMatch(/Malformed/);
  });

  it('rejects messages whose sender is unknown', async () => {
    const result = await routeMessage(
      { type: 'SET_API_BASE_URL', payload: 'https://api.dissipate.app' },
      ensureHmacKey,
      undefined,
    );
    expect(result.handled).toBe(false);
  });
});
