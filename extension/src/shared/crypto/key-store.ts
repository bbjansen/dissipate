/// <reference types="chrome"/>

/**
 * IndexedDB-backed storage for non-extractable CryptoKey objects.
 *
 * Why IDB and not chrome.storage.local?
 *   chrome.storage.local serialises everything as JSON, which strips CryptoKey
 *   metadata. IndexedDB uses the structured clone algorithm, which preserves
 *   non-extractable CryptoKey objects across page/SW restarts. This is the
 *   only browser-portable place to persist a key that the page itself can
 *   never read back as raw bytes.
 *
 * Migration:
 *   Previous installs persisted the HMAC key as raw bytes under
 *   `dissipate_hmac_key_bytes` in chrome.storage.local. On first boot after
 *   upgrade we import those bytes as a non-extractable CryptoKey, place it
 *   into IDB, verify the new key signs successfully, then delete the raw
 *   bytes. We never delete the legacy entry until the new key is proven
 *   usable.
 */

const DB_NAME = 'dissipate-secure-keys';
const DB_VERSION = 1;
const STORE_NAME = 'keys';
const HMAC_KEY_RECORD = 'hmac-installation-key';

const LEGACY_HMAC_BYTES_KEY = 'dissipate_hmac_key_bytes';

const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;

interface ChromeStorageLocalLike {
  get(keys: string[], cb: (result: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, cb?: () => void): void;
  remove(keys: string | string[], cb?: () => void): void;
}

function getChromeStorageLocal(): ChromeStorageLocalLike | undefined {
  // Some test environments stub chrome.storage.local without `remove`; we
  // still want graceful handling in that case.
  const storage = (globalThis as { chrome?: { storage?: { local?: unknown } } }).chrome
    ?.storage?.local;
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

function isArrayBufferLike(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) return true;
  // Cross-realm fallback: in jsdom/Node hybrids, an ArrayBuffer minted in
  // one realm fails `instanceof` in another. Duck-type by the tag and a
  // numeric byteLength.
  const tag = Object.prototype.toString.call(value);
  if (tag !== '[object ArrayBuffer]' && tag !== '[object SharedArrayBuffer]') {
    return false;
  }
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

async function generateNonExtractableHmacKey(): Promise<CryptoKey> {
  // generateKey is typed as CryptoKey | CryptoKeyPair because the same lib.dom
  // overload covers RSA/ECDSA; for HMAC it always returns a single CryptoKey.
  const key = await crypto.subtle.generateKey(HMAC_ALGORITHM, /* extractable */ false, ['sign']);
  return key as CryptoKey;
}

async function importNonExtractableHmacKey(bytes: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', bytes, HMAC_ALGORITHM, /* extractable */ false, ['sign']);
}

async function verifySigns(key: CryptoKey): Promise<void> {
  // Round-trip a probe so we fail loudly here rather than at the first
  // observation batch if the imported key is somehow unusable.
  const probe = new TextEncoder().encode('dissipate.keystore.probe');
  await crypto.subtle.sign('HMAC', key, probe);
}

/**
 * Returns the installation HMAC CryptoKey, generating one on first call.
 *
 * Order of resolution:
 *   1. Existing CryptoKey in IDB (steady state).
 *   2. Legacy raw bytes in chrome.storage.local — imported as non-extractable,
 *      written to IDB, then erased from storage.local.
 *   3. Fresh generated non-extractable key.
 */
export async function getOrCreateInstallationHmacKey(): Promise<CryptoKey> {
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
      // Only delete the raw bytes after the new key is committed and verified.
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
 * Returns true if a stored HMAC key exists in IDB. Used by callers that
 * want to peek without forcing key generation (e.g. routers that reject
 * batches when the install has not been initialised).
 */
export async function hasInstallationHmacKey(): Promise<boolean> {
  const db = await openDatabase();
  try {
    const existing = await idbGet<CryptoKey>(db, HMAC_KEY_RECORD);
    return existing instanceof CryptoKey;
  } finally {
    db.close();
  }
}

/**
 * Test/maintenance hook: removes the stored CryptoKey from IDB.
 * Not exported through the package barrel — used by tests only.
 */
export async function clearInstallationHmacKey(): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.delete(HMAC_KEY_RECORD);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error('IDB delete failed'));
    });
  } finally {
    db.close();
  }
}

export const __internals = {
  DB_NAME,
  STORE_NAME,
  HMAC_KEY_RECORD,
  LEGACY_HMAC_BYTES_KEY,
} as const;
