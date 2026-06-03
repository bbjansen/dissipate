import { describe, it, expect, beforeEach } from 'vitest';
import { configHandlers } from '../../../src/modules/config/handlers';
import { KeyManager } from '../../../src/modules/config/key-manager';
import { getTier } from '../../../src/modules/config/tier';
import { getDebugMode } from '../../../src/modules/config/runtime-flags';
import { getJwtToken } from '../../../src/modules/config/auth';

// chrome stub is provided by tests/setup.ts

// Helper: build a valid RS256 JWT
function makeRs256Token(sub = 'test'): string {
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    .replace(/=+$/u, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const body = btoa(JSON.stringify({ sub, exp: 9999999999 })).replace(/=+$/u, '');
  const sig = 'A'.repeat(40);
  return `${header}.${body}.${sig}`;
}

function resetLocalStorage(): void {
  (globalThis as unknown as {
    chrome: {
      storage: {
        local: { set: (items: Record<string, unknown>, cb?: () => void) => void };
      };
    };
  }).chrome.storage.local.set({
    dissipate_tier: undefined,
    dissipate_debug: undefined,
  });
}

function resetSessionStorage(): void {
  (globalThis as unknown as {
    chrome: {
      storage: {
        session: { set: (items: Record<string, unknown>, cb?: () => void) => void };
      };
    };
  }).chrome.storage.session.set({ dissipate_jwt_token: undefined });
}

describe('configHandlers', () => {
  let km: KeyManager;

  beforeEach(async () => {
    km = new KeyManager();
    await km.clear();
    resetLocalStorage();
    resetSessionStorage();
  });

  describe('GET_CONFIG', () => {
    it('returns a ConfigSnapshot with defaults', async () => {
      const result = await configHandlers['GET_CONFIG']!(undefined);
      expect(result.ok).toBe(true);
      const snapshot = result.data as {
        tier: number;
        debugMode: boolean;
        hasHmacKey: boolean;
        authToken: unknown;
      };
      expect(snapshot.tier).toBe(1);
      expect(snapshot.debugMode).toBe(false);
      expect(snapshot.hasHmacKey).toBe(false);
      expect(snapshot.authToken).toBeNull();
    });

    it('reflects state changes', async () => {
      await configHandlers['SET_TIER']!(2);
      await configHandlers['SET_DEBUG_MODE']!(true);
      await configHandlers['ROTATE_KEYS']!(undefined);

      const result = await configHandlers['GET_CONFIG']!(undefined);
      expect(result.ok).toBe(true);
      const snapshot = result.data as {
        tier: number;
        debugMode: boolean;
        hasHmacKey: boolean;
      };
      expect(snapshot.tier).toBe(2);
      expect(snapshot.debugMode).toBe(true);
      expect(snapshot.hasHmacKey).toBe(true);
    });
  });

  describe('SET_TIER', () => {
    it('persists a valid tier', async () => {
      const result = await configHandlers['SET_TIER']!(3);
      expect(result.ok).toBe(true);
      expect(await getTier()).toBe(3);
    });

    it('returns error for invalid tier', async () => {
      const result = await configHandlers['SET_TIER']!(0);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/Invalid tier/);
    });
  });

  describe('ROTATE_KEYS', () => {
    it('creates a new HMAC key in IDB', async () => {
      expect(await km.has()).toBe(false);
      const result = await configHandlers['ROTATE_KEYS']!(undefined);
      expect(result.ok).toBe(true);
      expect(await km.has()).toBe(true);
    });

    it('replaces an existing key', async () => {
      // Create initial key via getOrCreate.
      const first = await km.getOrCreate();

      // Rotate via handler.
      await configHandlers['ROTATE_KEYS']!(undefined);

      // The new key produces different signatures.
      const second = await km.getOrCreate();
      const probe = new TextEncoder().encode('rotation-handler-probe');
      const s1 = new Uint8Array(await crypto.subtle.sign('HMAC', first, probe));
      const s2 = new Uint8Array(await crypto.subtle.sign('HMAC', second, probe));
      expect(Array.from(s1)).not.toEqual(Array.from(s2));
    });
  });

  describe('SET_DEBUG_MODE', () => {
    it('enables debug mode', async () => {
      const result = await configHandlers['SET_DEBUG_MODE']!(true);
      expect(result.ok).toBe(true);
      expect(await getDebugMode()).toBe(true);
    });

    it('disables debug mode', async () => {
      await configHandlers['SET_DEBUG_MODE']!(true);
      const result = await configHandlers['SET_DEBUG_MODE']!(false);
      expect(result.ok).toBe(true);
      expect(await getDebugMode()).toBe(false);
    });

    it('returns error for non-boolean payload', async () => {
      const result = await configHandlers['SET_DEBUG_MODE']!('yes');
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/boolean/);
    });
  });

  describe('SET_JWT_TOKEN', () => {
    it('stores a valid RS256 JWT', async () => {
      const token = makeRs256Token();
      const result = await configHandlers['SET_JWT_TOKEN']!(token);
      expect(result.ok).toBe(true);
      expect(await getJwtToken()).toBe(token);
    });

    it('returns error for a non-RS256 token', async () => {
      const hs256Header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
        .replace(/=+$/u, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
      const body = btoa(JSON.stringify({ sub: 'a' })).replace(/=+$/u, '');
      const token = `${hs256Header}.${body}.${'A'.repeat(40)}`;
      const result = await configHandlers['SET_JWT_TOKEN']!(token);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/RS256/);
    });

    it('returns error for a non-string value', async () => {
      const result = await configHandlers['SET_JWT_TOKEN']!(12345);
      expect(result.ok).toBe(false);
    });
  });

  describe('CLEAR_JWT_TOKEN', () => {
    it('removes a previously stored token', async () => {
      const token = makeRs256Token();
      await configHandlers['SET_JWT_TOKEN']!(token);
      const result = await configHandlers['CLEAR_JWT_TOKEN']!(undefined);
      expect(result.ok).toBe(true);
      expect(await getJwtToken()).toBeNull();
    });

    it('succeeds even when no token is stored', async () => {
      const result = await configHandlers['CLEAR_JWT_TOKEN']!(undefined);
      expect(result.ok).toBe(true);
    });
  });
});
