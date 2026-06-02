import { describe, it, expect, beforeEach } from 'vitest';
import {
  getOrCreateInstallationHmacKey,
  hasInstallationHmacKey,
  clearInstallationHmacKey,
  __internals,
} from '../src/shared/crypto/key-store';

function chromeStorage(): {
  get(keys: string[], cb: (result: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, cb?: () => void): void;
  remove(keys: string | string[], cb?: () => void): void;
} {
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

function getLegacy(): Promise<unknown> {
  return new Promise((resolve) => {
    chromeStorage().get([__internals.LEGACY_HMAC_BYTES_KEY], (result) =>
      resolve(result[__internals.LEGACY_HMAC_BYTES_KEY]),
    );
  });
}

function setLegacy(bytes: ArrayBuffer): Promise<void> {
  return new Promise((resolve) => {
    chromeStorage().set({ [__internals.LEGACY_HMAC_BYTES_KEY]: bytes }, () => resolve());
  });
}

describe('key-store', () => {
  beforeEach(async () => {
    await clearInstallationHmacKey();
    await new Promise<void>((resolve) =>
      chromeStorage().remove([__internals.LEGACY_HMAC_BYTES_KEY], () => resolve()),
    );
  });

  it('generates a non-extractable HMAC CryptoKey on first call', async () => {
    expect(await hasInstallationHmacKey()).toBe(false);
    const key = await getOrCreateInstallationHmacKey();
    expect(key).toBeInstanceOf(CryptoKey);
    expect(key.extractable).toBe(false);
    expect(key.algorithm.name).toBe('HMAC');
    expect((key.algorithm as { hash: { name: string } }).hash.name).toBe('SHA-256');
    expect(key.usages).toContain('sign');
    expect(key.usages).not.toContain('verify');
    expect(await hasInstallationHmacKey()).toBe(true);
  });

  it('returns the same key bytes across calls (persists to IDB)', async () => {
    const k1 = await getOrCreateInstallationHmacKey();
    const k2 = await getOrCreateInstallationHmacKey();
    const probe = new TextEncoder().encode('idb-persist');
    const s1 = new Uint8Array(await crypto.subtle.sign('HMAC', k1, probe));
    const s2 = new Uint8Array(await crypto.subtle.sign('HMAC', k2, probe));
    expect(Array.from(s1)).toEqual(Array.from(s2));
  });

  it('migrates legacy raw bytes from chrome.storage.local into IDB and erases the legacy entry', async () => {
    // Seed legacy storage with a known key. Using crypto.subtle.exportKey so
    // the bytes are guaranteed to be a valid HMAC-SHA256 key.
    const extractable = await crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256' },
      true,
      ['sign'],
    );
    const exportedBytes = await crypto.subtle.exportKey('raw', extractable);
    await setLegacy(exportedBytes);

    // First call should migrate.
    const migrated = await getOrCreateInstallationHmacKey();
    expect(migrated).toBeInstanceOf(CryptoKey);
    expect(migrated.extractable).toBe(false);

    // The migrated key must produce identical signatures to the original.
    const probe = new TextEncoder().encode('migration-check');
    const expected = new Uint8Array(await crypto.subtle.sign('HMAC', extractable, probe));
    const actual = new Uint8Array(await crypto.subtle.sign('HMAC', migrated, probe));
    expect(Array.from(actual)).toEqual(Array.from(expected));

    // Legacy bytes must be gone.
    expect(await getLegacy()).toBeUndefined();
  });

  it('does not delete legacy bytes if no key exists in storage', async () => {
    // Nothing seeded.
    await getOrCreateInstallationHmacKey();
    // Legacy still empty (we never wrote it).
    expect(await getLegacy()).toBeUndefined();
  });
});
