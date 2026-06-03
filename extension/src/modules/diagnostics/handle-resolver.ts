/// <reference types="chrome"/>
/* eslint-disable no-restricted-syntax -- handle-resolver manages its own chrome.storage.local persistence; no typed KV namespace covers handle mappings at this layer */

/**
 * Hash-to-handle resolver for the Shield overlay.
 *
 * The server returns flagged accounts as HMAC-hashed platform_author_id values.
 * The overlay sees raw screen names (handles) in the X DOM. This module bridges
 * the gap by maintaining a local mapping: hashed_author_id → lowercase screen_name.
 *
 * The mapping is populated during observation processing where both the raw
 * handle and the resulting HMAC hash are available. It is stored in
 * chrome.storage.local for persistence across service worker restarts.
 *
 * Ported from background/handle-resolver.ts and adapted for the modules/
 * package layout. The chrome.storage.local coupling is explicit (not injected)
 * because this resolver is tightly bound to the extension's persistence layer.
 *
 * Lifecycle:
 *   1. Call initHandleResolver() once at startup.
 *   2. Call registerMapping(hash, screenName) after pseudonymising each observation.
 *   3. Call resolveHandle(hash) to look up a screen name from a hashed author ID.
 *   4. Call persistMappings() periodically (or on alarm) to flush to storage.
 */

const LOG_PREFIX = '[diagnostics/HandleResolver]';
const STORAGE_KEY = 'dissipate_hash_to_handle';

/** Maximum number of entries before eviction kicks in. */
const MAX_ENTRIES = 50_000;

/** Fraction of oldest entries to evict when the cap is exceeded. */
const EVICTION_RATIO = 0.1;

/** In-memory map: HMAC-hashed author_id (64 hex chars) → lowercase screen_name. */
let memoryMap: Map<string, string> = new Map();

/**
 * Insertion-order tracking for LRU-style eviction.
 * The front of the array is the oldest entry.
 */
let insertionOrder: string[] = [];

/** Whether the resolver has finished loading from storage. */
let loaded = false;

/** Whether there are unsaved changes since the last persist. */
let dirty = false;

/** Guards against concurrent persist writes. */
let persistInProgress = false;

/**
 * Buffer for registrations that arrive before initHandleResolver() completes.
 * Set to null once init is done and the buffer has been drained.
 */
let preInitBuffer: Array<{ hashedId: string; screenName: string }> | null = [];

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function evictOldest(): void {
  if (memoryMap.size <= MAX_ENTRIES) return;

  const evictCount = Math.ceil(MAX_ENTRIES * EVICTION_RATIO);
  const toRemove = insertionOrder.splice(0, evictCount);

  for (const key of toRemove) {
    memoryMap.delete(key);
  }

  dirty = true;
  console.log(LOG_PREFIX, `Evicted ${toRemove.length} oldest entries; ${memoryMap.size} remaining`);
}

function mergePreInitBuffer(): void {
  if (!preInitBuffer) return;

  const buffered = preInitBuffer;
  preInitBuffer = null;

  for (const { hashedId, screenName } of buffered) {
    registerMapping(hashedId, screenName);
  }

  if (buffered.length > 0) {
    console.log(LOG_PREFIX, `Merged ${buffered.length} buffered pre-init registrations`);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Load the hash-to-handle mapping from chrome.storage.local into memory.
 * Must be called once at service-worker startup before any other method.
 */
export async function initHandleResolver(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) {
        console.error(
          LOG_PREFIX,
          'Failed to load mappings from storage:',
          chrome.runtime.lastError.message,
        );
        memoryMap = new Map();
        insertionOrder = [];
        loaded = true;
        dirty = false;
        mergePreInitBuffer();
        resolve();
        return;
      }

      const stored = result[STORAGE_KEY];
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        const entries = Object.entries(stored as Record<string, string>);
        memoryMap = new Map(entries);
        insertionOrder = entries.map(([key]) => key);
        console.log(LOG_PREFIX, 'Loaded', memoryMap.size, 'hash-to-handle mappings');
      } else {
        memoryMap = new Map();
        insertionOrder = [];
      }

      loaded = true;
      dirty = false;
      mergePreInitBuffer();
      resolve();
    });
  });
}

/**
 * Register a mapping from a hashed author ID to a raw screen name.
 *
 * If called before initHandleResolver() completes the registration is buffered
 * and merged automatically after init finishes.
 *
 * @param hashedId  - HMAC-SHA256 hex hash of the author ID (64 chars).
 * @param screenName - Raw screen name / handle (stored lowercased).
 */
export function registerMapping(hashedId: string, screenName: string): void {
  if (!loaded) {
    preInitBuffer?.push({ hashedId, screenName });
    return;
  }

  const normalised = screenName.toLowerCase();
  const existing = memoryMap.get(hashedId);
  if (existing === normalised) return;

  if (existing !== undefined) {
    const idx = insertionOrder.indexOf(hashedId);
    if (idx !== -1) insertionOrder.splice(idx, 1);
  }

  memoryMap.set(hashedId, normalised);
  insertionOrder.push(hashedId);
  dirty = true;

  evictOldest();
}

/**
 * Resolve a hashed author ID to its raw screen name.
 *
 * @param hashedId - HMAC-SHA256 hex hash (64 chars).
 * @returns Lowercase screen name, or null if not found / not ready.
 */
export function resolveHandle(hashedId: string): string | null {
  if (!loaded) return null;
  return memoryMap.get(hashedId) ?? null;
}

/**
 * Resolve multiple hashed author IDs in bulk.
 *
 * @param hashedIds - Array of HMAC-SHA256 hex hashes.
 * @returns Map of hashedId → screen name for entries that are resolved.
 */
export function resolveHandlesBulk(hashedIds: string[]): Map<string, string> {
  const result = new Map<string, string>();
  if (!loaded) return result;

  for (const id of hashedIds) {
    const handle = memoryMap.get(id);
    if (handle) result.set(id, handle);
  }
  return result;
}

/**
 * Flush the in-memory mapping to chrome.storage.local.
 * Only writes when there are unsaved changes (dirty flag is set).
 *
 * Uses persistInProgress to ensure the dirty flag is not cleared prematurely
 * when a new registration arrives during an in-flight write.
 */
export async function persistMappings(): Promise<void> {
  if (!dirty || persistInProgress) return;

  persistInProgress = true;
  dirty = false;

  const obj: Record<string, string> = Object.fromEntries(memoryMap);
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: obj }, () => {
      persistInProgress = false;

      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to persist mappings:', chrome.runtime.lastError.message);
        dirty = true;
      }

      resolve();
    });
  });
}

/**
 * Return diagnostic counters for this resolver (for use in DebugStats).
 */
export function getResolverStats(): { count: number; loaded: boolean; dirty: boolean } {
  return { count: memoryMap.size, loaded, dirty };
}

/**
 * Reset all in-memory state. Intended for use in tests only.
 * @internal
 */
export function _resetForTest(): void {
  memoryMap = new Map();
  insertionOrder = [];
  loaded = false;
  dirty = false;
  persistInProgress = false;
  preInitBuffer = [];
}
