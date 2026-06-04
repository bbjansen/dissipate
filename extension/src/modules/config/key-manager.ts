/// <reference types="chrome"/>

/**
 * KeyManager — HMAC installation key lifecycle.
 *
 * The primary key is a non-extractable CryptoKey persisted in IndexedDB via
 * the same IDB store used by shared/crypto/key-store.ts. A parallel legacy
 * path stores raw bytes in chrome.storage.local for content scripts that
 * cannot reach the SW's IndexedDB origin; that legacy path is migrated to IDB
 * on first call after upgrade and then erased.
 *
 * Decomposition:
 *   - key-manager.constants       — DB / record / legacy-key identifiers
 *   - key-manager.idb             — Promise-wrapped IDB primitives
 *   - key-manager.chrome-storage  — legacy chrome.storage.local helpers
 *   - key-manager.crypto          — WebCrypto generate / import / verify
 *   - key-manager (this)          — lifecycle orchestration (get/rotate/clear)
 */

import {
  deleteLegacyHmacBytes,
  getLegacyHmacBytes,
  getLegacyRawBytes,
  setLegacyRawBytes,
} from './key-manager.chrome-storage';
import {
  DB_NAME,
  HMAC_KEY_RECORD,
  LEGACY_HMAC_BYTES_KEY,
  STORE_NAME,
} from './key-manager.constants';
import {
  generateNonExtractableHmacKey,
  importNonExtractableHmacKey,
  verifySigns,
} from './key-manager.crypto';
import { idbDelete, idbGet, idbPut, openDatabase } from './key-manager.idb';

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
    return setLegacyRawBytes(bytes);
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
