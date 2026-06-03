/// <reference types="chrome"/>
/* eslint-disable no-restricted-syntax -- stats-collector reads chrome.storage.local byte usage and last-upload-error; no typed KV namespace covers these diagnostic reads */

/**
 * Debug statistics collector.
 *
 * Dependencies are injected via the `StatsDeps` interface so that the
 * composition root (entry-point / service-worker) can wire up the real
 * store queries without the diagnostics module importing from SQLite or
 * any other module directly.
 *
 * This keeps the diagnostics module free of hard transitive dependencies
 * and makes it straightforward to test with mocks.
 */

import type { DebugStats } from './types';

// ---------------------------------------------------------------------------
// Dependency interface
// ---------------------------------------------------------------------------

/**
 * All external queries required to build a DebugStats snapshot.
 * Implementations are provided by the composition root.
 */
export interface StatsDeps {
  /**
   * Return the number of distinct author_id_hash values in the observations
   * table.
   */
  getUniqueAuthorCount(): Promise<number>;

  /**
   * Return the number of observations that share a post_id_hash with at least
   * one other row (i.e. potential duplicates).
   */
  getDuplicateObservationCount(): Promise<number>;

  /**
   * Return the total number of rows across the observations + accounts tables.
   */
  getTotalDbRows(): Promise<number>;

  /**
   * Return true if a valid HMAC key is currently available in the key store.
   */
  isHmacKeyPresent(): Promise<boolean>;

  /**
   * Return the full collector hash string, or null if not configured.
   */
  getCollectorHash(): Promise<string | null>;

  /**
   * Return the configured API base URL.
   */
  getApiBaseUrl(): Promise<string>;

  /**
   * Return the last upload error message from persistent storage, or null.
   */
  getLastUploadError(): Promise<string | null>;

  /**
   * Return the number of bytes currently used by chrome.storage.local.
   * Must resolve with 0 if the API is unavailable in the current context.
   */
  getStorageBytes(): Promise<number>;
}

// ---------------------------------------------------------------------------
// Collector
// ---------------------------------------------------------------------------

/**
 * Collect a DebugStats snapshot by calling each dependency method in parallel.
 *
 * @param deps - Injected dependency implementations.
 * @returns A populated DebugStats object.
 */
export async function collectDebugStats(deps: StatsDeps): Promise<DebugStats> {
  const [
    uniqueAuthors,
    duplicateObservations,
    dbSizeRows,
    hmacKeyPresent,
    collectorHashFull,
    apiBaseUrl,
    lastUploadError,
    storageBytes,
  ] = await Promise.all([
    deps.getUniqueAuthorCount(),
    deps.getDuplicateObservationCount(),
    deps.getTotalDbRows(),
    deps.isHmacKeyPresent(),
    deps.getCollectorHash(),
    deps.getApiBaseUrl(),
    deps.getLastUploadError(),
    deps.getStorageBytes(),
  ]);

  return {
    uniqueAuthors,
    duplicateObservations,
    dbSizeRows,
    hmacKeyPresent,
    collectorHashFull,
    apiBaseUrl,
    lastUploadError,
    storageBytes,
  };
}

// ---------------------------------------------------------------------------
// chrome.storage.local helpers (used by the composition root wiring)
// ---------------------------------------------------------------------------

/**
 * Read chrome.storage.local byte usage.
 * Returns 0 on any error (non-critical diagnostic value).
 */
export async function readStorageBytes(): Promise<number> {
  try {
    return await new Promise<number>((resolve) => {
      chrome.storage.local.getBytesInUse(null, resolve);
    });
  } catch {
    return 0;
  }
}

/**
 * Read the last upload error from chrome.storage.local.
 * Returns null on any error or when the key is absent.
 */
export async function readLastUploadError(): Promise<string | null> {
  try {
    const data = await new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.local.get({ dissipate_last_upload_error: null }, resolve);
    });
    return (data['dissipate_last_upload_error'] as string) ?? null;
  } catch {
    return null;
  }
}
