/* eslint-disable no-restricted-syntax -- score-cache manages its own chrome.storage.local persistence for the flagged-accounts KV layer */
/**
 * Shield score cache — two-layer cache for flagged account lookups.
 *
 * Layer 1: In-memory Map with TTL expiry (fast, per-session).
 * Layer 2: chrome.storage.local under the key `dissipate_flagged_accounts`
 *          (survives page reloads, shared with background service worker).
 *
 * Ported from:
 *  - The local-check-cache section of content-scripts/shield-overlay.ts
 *  - background/shield-cache.ts (KV-backed cache management)
 */

import type { FlaggedAccountCacheEntry, FlaggedAccountCache } from './types';

const LOG_PREFIX = '[Shield ScoreCache]';

// ── KV storage constants ───────────────────────────────────────────────────

export const CACHE_STORAGE_KEY = 'dissipate_flagged_accounts';
export const CACHE_LAST_SYNC_KEY = 'dissipate_shield_cache_last_sync';

// ── In-memory layer ────────────────────────────────────────────────────────

const LOCAL_CACHE_TTL_MS = 60_000; // 60 seconds

interface LocalCacheValue {
  entry: FlaggedAccountCacheEntry | null;
  ts: number;
}

const localCache = new Map<string, LocalCacheValue>();

// ── KV-backed layer ────────────────────────────────────────────────────────

/** Full account map persisted to chrome.storage.local. */
let kvCache: FlaggedAccountCache = {};
let kvLoaded = false;

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Look up a single lowercased handle. Returns the cache entry or null.
 * Checks in-memory TTL cache first, then falls back to the KV-backed store.
 */
export function get(handle: string): FlaggedAccountCacheEntry | null {
  const key = handle.toLowerCase();

  // Layer 1 — in-memory with TTL
  const local = localCache.get(key);
  if (local) {
    if (Date.now() - local.ts < LOCAL_CACHE_TTL_MS) {
      return local.entry;
    }
    // Stale — evict before continuing
    localCache.delete(key);
  }

  evictStale();

  // Layer 2 — KV-backed memory map
  const entry = kvCache[key] ?? null;

  // Populate in-memory layer for next access
  localCache.set(key, { entry, ts: Date.now() });

  return entry;
}

/**
 * Store a single entry in both in-memory and KV-backed layers.
 * The KV write is fire-and-forget (non-blocking).
 */
export function set(handle: string, entry: FlaggedAccountCacheEntry | null): void {
  const key = handle.toLowerCase();

  localCache.set(key, { entry, ts: Date.now() });

  if (entry !== null) {
    kvCache[key] = entry;
  } else {
    delete kvCache[key];
  }

  persistKv();
}

/**
 * Remove a single entry from both cache layers.
 */
export function invalidate(handle: string): void {
  const key = handle.toLowerCase();
  localCache.delete(key);
  delete kvCache[key];
  persistKv();
}

/**
 * Bulk-insert a map of handle → entry into both layers.
 * This replaces the entire KV-backed cache (full refresh semantics).
 */
export function bulkSet(entries: FlaggedAccountCache): void {
  kvCache = { ...entries };

  // Warm the in-memory layer for each entry
  for (const [key, entry] of Object.entries(entries)) {
    localCache.set(key.toLowerCase(), { entry, ts: Date.now() });
  }

  persistKv();
}

/**
 * Flush the in-memory layer only (does not touch KV).
 * Useful when an external cache refresh is detected via chrome.storage.onChanged.
 */
export function clearLocalLayer(): void {
  localCache.clear();
}

/**
 * Return size statistics.
 */
export function getStats(): { kvCount: number; localCount: number; kvLoaded: boolean } {
  return {
    kvCount: Object.keys(kvCache).length,
    localCount: localCache.size,
    kvLoaded,
  };
}

// ── Internals ──────────────────────────────────────────────────────────────

function evictStale(): void {
  const now = Date.now();
  for (const [key, value] of localCache) {
    if (now - value.ts >= LOCAL_CACHE_TTL_MS) {
      localCache.delete(key);
    }
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Debounced write to chrome.storage.local (150 ms). */
function persistKv(): void {
  if (persistTimer !== null) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({
        [CACHE_STORAGE_KEY]: kvCache,
        [CACHE_LAST_SYNC_KEY]: new Date().toISOString(),
      });
    }
  }, 150);
}

/**
 * Load the KV layer from chrome.storage.local.
 * Should be called once on module init in the background service worker.
 */
export async function loadFromStorage(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) {
      kvLoaded = true;
      resolve();
      return;
    }

    chrome.storage.local.get([CACHE_STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to load cache from storage:', chrome.runtime.lastError.message);
        kvLoaded = true;
        resolve();
        return;
      }
      const stored = result[CACHE_STORAGE_KEY];
      if (stored && typeof stored === 'object') {
        kvCache = stored as FlaggedAccountCache;
      }
      kvLoaded = true;
      console.log(LOG_PREFIX, 'Loaded', Object.keys(kvCache).length, 'entries from storage');
      resolve();
    });
  });
}
