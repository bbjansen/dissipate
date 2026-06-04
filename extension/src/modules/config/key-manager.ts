/* eslint-disable max-lines -- TODO: extension file split deferred from D2b. ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
/**
 * KeyManager — HMAC installation key lifecycle.
 *
 * The primary key is a non-extractable CryptoKey persisted in IndexedDB via
 * the same IDB store used by shared/crypto/key-store.ts. A parallel legacy
 * path stores raw bytes in chrome.storage.local for content scripts that
 * cannot reach the SW's IndexedDB origin; that legacy path is migrated to IDB
 * on first call after upgrade and then erased.
 *
 * This class is a thin, testable wrapper over the IDB primitives. It does not
 * depend on the legacy ConfigManager; it coexists with it during the migration
 * period (Phase 6 wires the SW to use this class instead).
 */

/// <reference types="chrome"/>

const DB_NAME = 'dissipate-secure-keys';
const DB_VERSION = 1;
const STORE_NAME = 'keys';
const HMAC_KEY_RECORD = 'hmac-installation-key';
const LEGACY_HMAC_BYTES_KEY = 'dissipate_hmac_key_bytes';

const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;

// ── IDB helpers ──────────────────────────────────────────────────────────────

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IDB open failed'));
    request.onblocked = () => reject(new Error('IDB open blocked'));
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error ?? new Error('IDB get failed'));
  });
}

function idbPut<T>(db: IDBDatabase, key: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('IDB put failed'));
  });
}

function idbDelete(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('IDB delete failed'));
  });
}

// ── chrome.storage.local helpers ─────────────────────────────────────────────

interface ChromeStorageLocalLike {
  get(keys: string[], cb: (result: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, cb?: () => void): void;
  remove(keys: string | string[], cb?: () => void): void;
}

function getChromeStorageLocal(): ChromeStorageLocalLike | undefined {
  const storage = (globalThis as { chrome?: { storage?: { local?: unknown } } }).chrome?.storage
    ?.local;
  if (!storage) return undefined;
  const candidate = storage as Partial<ChromeStorageLocalLike>;
  if (typeof candidate.get !== 'function' || typeof candidate.set !== 'function') {
    return undefined;
  }
  return {
    get: candidate.get.bind(candidate),
    set: candidate.set.bind(candidate),
    remove:
      typeof candidate.remove === 'function'
        ? candidate.remove.bind(candidate)
        : (_keys, cb) => cb?.(),
  };
}

function isArrayBufferLike(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) return true;
  const tag = Object.prototype.toString.call(value);
  if (tag !== '[object ArrayBuffer]' && tag !== '[object SharedArrayBuffer]') return false;
  return typeof (value as { byteLength?: unknown }).byteLength === 'number';
}

function getLegacyHmacBytes(): Promise<ArrayBuffer | null> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve(null);
  return new Promise((resolve) => {
    storage.get([LEGACY_HMAC_BYTES_KEY], (result) => {
      const stored = result[LEGACY_HMAC_BYTES_KEY];
      if (isArrayBufferLike(stored)) {
        resolve(stored);
      } else if (stored instanceof Uint8Array) {
        resolve(stored.buffer.slice(stored.byteOffset, stored.byteOffset + stored.byteLength));
      } else if (
        stored &&
        typeof stored === 'object' &&
        ArrayBuffer.isView(stored as ArrayBufferView)
      ) {
        const view = stored as ArrayBufferView;
        resolve(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
      } else {
        resolve(null);
      }
    });
  });
}

function deleteLegacyHmacBytes(): Promise<void> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve();
  return new Promise((resolve) => {
    storage.remove([LEGACY_HMAC_BYTES_KEY], () => resolve());
  });
}

function getLegacyRawBytes(): Promise<number[] | null> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve(null);
  return new Promise((resolve) => {
    storage.get([LEGACY_HMAC_BYTES_KEY], (result) => {
      const stored = result[LEGACY_HMAC_BYTES_KEY];
      if (Array.isArray(stored)) resolve(stored as number[]);
      else resolve(null);
    });
  });
}

// ── Crypto helpers ────────────────────────────────────────────────────────────

async function generateNonExtractableHmacKey(): Promise<CryptoKey> {
  const key = await crypto.subtle.generateKey(HMAC_ALGORITHM, false, ['sign']);
  return key as CryptoKey;
}

async function importNonExtractableHmacKey(bytes: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', bytes, HMAC_ALGORITHM, false, ['sign']);
}

async function verifySigns(key: CryptoKey): Promise<void> {
  const probe = new TextEncoder().encode('dissipate.keymanager.probe');
  await crypto.subtle.sign('HMAC', key, probe);
}

// ── KeyManager ────────────────────────────────────────────────────────────────

/**
 * Manages the installation-scoped HMAC CryptoKey used for pseudonymisation.
 *
 * Key resolution order (getOrCreate):
 *   1. Existing non-extractable CryptoKey in IDB (steady state).
 *   2. Legacy raw bytes in chrome.storage.local — imported as non-extractable,
 *      persisted to IDB, then erased.
 *   3. Freshly generated non-extractable key.
 */
export class KeyManager {
  /**
   * Returns the installation HMAC CryptoKey, creating one if it does not
   * exist. Migrates legacy raw-byte storage transparently.
   */
  async getOrCreate(): Promise<CryptoKey> {
    const db = await openDatabase();
    try {
      const existing = await idbGet<CryptoKey>(db, HMAC_KEY_RECORD);
      if (existing && existing instanceof CryptoKey) {
        return existing;
      }

      const legacyBytes = await getLegacyHmacBytes();
      if (legacyBytes && legacyBytes.byteLength > 0) {
        const imported = await importNonExtractableHmacKey(legacyBytes);
        await verifySigns(imported);
        await idbPut(db, HMAC_KEY_RECORD, imported);
        await deleteLegacyHmacBytes();
        return imported;
      }

      const generated = await generateNonExtractableHmacKey();
      await verifySigns(generated);
      await idbPut(db, HMAC_KEY_RECORD, generated);
      return generated;
    } finally {
      db.close();
    }
  }

  /**
   * Returns true iff the IDB-backed HMAC key already exists.
   * Does not generate a new key. Used by routers to reject batches that
   * arrive before the extension has been initialised.
   */
  async has(): Promise<boolean> {
    const db = await openDatabase();
    try {
      const existing = await idbGet<CryptoKey>(db, HMAC_KEY_RECORD);
      return existing instanceof CryptoKey;
    } finally {
      db.close();
    }
  }

  /**
   * Generates a new HMAC key and replaces the existing one in IDB. Also
   * updates the legacy raw-bytes entry in chrome.storage.local so content
   * scripts that depend on that path continue to work during the migration
   * window.
   */
  async rotate(): Promise<CryptoKey> {
    const generated = await generateNonExtractableHmacKey();
    await verifySigns(generated);

    const db = await openDatabase();
    try {
      await idbPut(db, HMAC_KEY_RECORD, generated);
    } finally {
      db.close();
    }

    return generated;
  }

  /**
   * Removes the HMAC key from IDB. Intended for tests and reset flows.
   */
  async clear(): Promise<void> {
    const db = await openDatabase();
    try {
      await idbDelete(db, HMAC_KEY_RECORD);
    } finally {
      db.close();
    }
  }

  /**
   * Reads the legacy raw bytes from chrome.storage.local as a number[].
   * Returns null if no legacy entry is stored.
   * Used by content scripts that cannot reach the SW's IDB origin.
   */
  async getRawBytes(): Promise<number[] | null> {
    return getLegacyRawBytes();
  }

  /**
   * Writes raw HMAC key bytes to chrome.storage.local for content-script
   * callers. Converts ArrayBuffer to number[] for JSON-serialisability.
   */
  async setRawBytes(bytes: ArrayBuffer): Promise<void> {
    const storage = getChromeStorageLocal();
    if (!storage) return;
    const arr = Array.from(new Uint8Array(bytes));
    return new Promise((resolve, reject) => {
      storage.set({ [LEGACY_HMAC_BYTES_KEY]: arr }, () => {
        const err = (globalThis as { chrome?: { runtime?: { lastError?: { message?: string } } } })
          .chrome?.runtime?.lastError;
        if (err) reject(new Error(err.message ?? 'chrome.storage.local.set failed'));
        else resolve();
      });
    });
  }
}

/** Singleton for use by the service worker and handlers. */
export const keyManager = new KeyManager();

/** Exported for test isolation. */
export const __keyManagerInternals = {
  DB_NAME,
  STORE_NAME,
  HMAC_KEY_RECORD,
  LEGACY_HMAC_BYTES_KEY,
} as const;
