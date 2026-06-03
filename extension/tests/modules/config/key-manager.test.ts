import { describe, it, expect, beforeEach } from 'vitest';

import { KeyManager, __keyManagerInternals } from '../../../src/modules/config/key-manager';

// chrome stub is provided by tests/setup.ts

function chromeStorage() {
  return (
    globalThis as unknown as {
      chrome: {
        storage: {
          local: {
            get(keys: string[], cb: (result: Record<string, unknown>) => void): void;
            set(items: Record<string, unknown>, cb?: () => void): void;
            remove(keys: string | string[], cb?: () => void): void;
          };
        };
      };
    }
  ).chrome.storage.local;
}

function getLegacyBytes(): Promise<unknown> {
  return new Promise((resolve) => {
    chromeStorage().get([__keyManagerInternals.LEGACY_HMAC_BYTES_KEY], (result) =>
      resolve(result[__keyManagerInternals.LEGACY_HMAC_BYTES_KEY]),
    );
  });
}

function setLegacyBytes(bytes: ArrayBuffer): Promise<void> {
  return new Promise((resolve) => {
    chromeStorage().set({ [__keyManagerInternals.LEGACY_HMAC_BYTES_KEY]: bytes }, () => resolve());
  });
}

function removeLegacyBytes(): Promise<void> {
  return new Promise((resolve) => {
    chromeStorage().remove([__keyManagerInternals.LEGACY_HMAC_BYTES_KEY], () => resolve());
  });
}

describe('KeyManager', () => {
  let km: KeyManager;

  beforeEach(async () => {
    km = new KeyManager();
    await km.clear();
    await removeLegacyBytes();
  });

  describe('getOrCreate()', () => {
    it('generates a non-extractable HMAC-SHA256 CryptoKey on first call', async () => {
      expect(await km.has()).toBe(false);
      const key = await km.getOrCreate();
      expect(key).toBeInstanceOf(CryptoKey);
      expect(key.extractable).toBe(false);
      expect(key.algorithm.name).toBe('HMAC');
      expect((key.algorithm as unknown as { hash: { name: string } }).hash.name).toBe('SHA-256');
      expect(key.usages).toContain('sign');
    });

    it('returns the same key across repeated calls (IDB persistence)', async () => {
      const k1 = await km.getOrCreate();
      const k2 = await km.getOrCreate();
      const probe = new TextEncoder().encode('persistence-probe');
      const s1 = new Uint8Array(await crypto.subtle.sign('HMAC', k1, probe));
      const s2 = new Uint8Array(await crypto.subtle.sign('HMAC', k2, probe));
      expect(Array.from(s1)).toEqual(Array.from(s2));
    });

    it('migrates legacy ArrayBuffer bytes from chrome.storage.local to IDB', async () => {
      // Generate a known extractable key and seed legacy storage.
      const extractable = await crypto.subtle.generateKey(
        { name: 'HMAC', hash: 'SHA-256' },
        true,
        ['sign'],
      );
      const bytes = await crypto.subtle.exportKey('raw', extractable);
      await setLegacyBytes(bytes);

      const migrated = await km.getOrCreate();

      // Must produce identical signatures to the original.
      const probe = new TextEncoder().encode('migration-check');
      const expected = new Uint8Array(await crypto.subtle.sign('HMAC', extractable, probe));
      const actual = new Uint8Array(await crypto.subtle.sign('HMAC', migrated, probe));
      expect(Array.from(actual)).toEqual(Array.from(expected));
    });

    it('erases legacy bytes after successful migration', async () => {
      const extractable = await crypto.subtle.generateKey(
        { name: 'HMAC', hash: 'SHA-256' },
        true,
        ['sign'],
      );
      const bytes = await crypto.subtle.exportKey('raw', extractable);
      await setLegacyBytes(bytes);

      await km.getOrCreate();

      expect(await getLegacyBytes()).toBeUndefined();
    });
  });

  describe('has()', () => {
    it('returns false before any key has been created', async () => {
      expect(await km.has()).toBe(false);
    });

    it('returns true after getOrCreate()', async () => {
      await km.getOrCreate();
      expect(await km.has()).toBe(true);
    });

    it('returns false after clear()', async () => {
      await km.getOrCreate();
      await km.clear();
      expect(await km.has()).toBe(false);
    });
  });

  describe('rotate()', () => {
    it('replaces the stored key with a new one', async () => {
      const original = await km.getOrCreate();
      const rotated = await km.rotate();

      // Both are valid CryptoKeys.
      expect(rotated).toBeInstanceOf(CryptoKey);
      expect(rotated.extractable).toBe(false);

      // The new key must produce different signatures from the original.
      // (With overwhelming probability — SHA-256 collision is negligible.)
      const probe = new TextEncoder().encode('rotation-probe');
      const s1 = new Uint8Array(await crypto.subtle.sign('HMAC', original, probe));
      const s2 = new Uint8Array(await crypto.subtle.sign('HMAC', rotated, probe));
      // After rotation getOrCreate should return the new key.
      const s3 = new Uint8Array(await crypto.subtle.sign('HMAC', await km.getOrCreate(), probe));
      expect(Array.from(s3)).toEqual(Array.from(s2));
      // Original and rotated should differ.
      expect(Array.from(s1)).not.toEqual(Array.from(s2));
    });
  });

  describe('clear()', () => {
    it('removes the key from IDB', async () => {
      await km.getOrCreate();
      expect(await km.has()).toBe(true);
      await km.clear();
      expect(await km.has()).toBe(false);
    });
  });

  describe('getRawBytes() / setRawBytes()', () => {
    it('returns null when no legacy bytes are stored', async () => {
      expect(await km.getRawBytes()).toBeNull();
    });

    it('round-trips bytes through chrome.storage.local', async () => {
      const extractable = await crypto.subtle.generateKey(
        { name: 'HMAC', hash: 'SHA-256' },
        true,
        ['sign'],
      );
      const bytes = await crypto.subtle.exportKey('raw', extractable);
      await km.setRawBytes(bytes);

      const stored = await km.getRawBytes();
      expect(Array.isArray(stored)).toBe(true);
      expect(stored?.length).toBe(new Uint8Array(bytes).length);

      // Ensure the bytes round-trip correctly.
      const roundTripped = new Uint8Array(stored!).buffer;
      const reimported = await crypto.subtle.importKey(
        'raw',
        roundTripped,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
      );
      const probe = new TextEncoder().encode('roundtrip-probe');
      const s1 = new Uint8Array(await crypto.subtle.sign('HMAC', extractable, probe));
      const s2 = new Uint8Array(await crypto.subtle.sign('HMAC', reimported, probe));
      expect(Array.from(s1)).toEqual(Array.from(s2));
    });
  });
});
