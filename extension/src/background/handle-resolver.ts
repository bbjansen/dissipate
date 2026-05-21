/// <reference types="chrome"/>

/**
 * Hash-to-handle resolver for the Shield overlay.
 *
 * The server returns flagged accounts as HMAC-hashed platform_author_id values.
 * The overlay sees raw screen names (handles) in the X DOM. This module bridges
 * the gap by maintaining a local mapping: hashed_author_id -> lowercase screen_name.
 *
 * The mapping is populated during observation processing (service-worker.ts) where
 * both the raw handle and the resulting HMAC hash are available. It is stored in
 * chrome.storage.local for persistence across service worker restarts.
 *
 * Usage:
 *   - Call initHandleResolver() once at startup.
 *   - Call registerMapping(hash, screenName) after pseudonymizing each observation.
 *   - Call resolveHandle(hash) to look up a screen name from a hashed author ID.
 *   - Call persistMappings() periodically to flush to chrome.storage.local.
 */

const LOG_PREFIX = '[Handle Resolver]';
const STORAGE_KEY = 'dissipate_hash_to_handle';

/** Maximum number of entries before eviction kicks in. */
const MAX_ENTRIES = 50_000;

/** Fraction of oldest entries to evict when the cap is exceeded. */
const EVICTION_RATIO = 0.1;

/** In-memory map: HMAC-hashed author_id (64 hex chars) -> lowercase screen_name. */
let memoryMap: Map<string, string> = new Map();

/**
 * Insertion-order tracking. Entries are appended on registration and loaded from
 * storage in their persisted order. Used to determine which entries are oldest
 * during eviction (the front of the array is oldest).
 */
let insertionOrder: string[] = [];

/** Track whether the map has been loaded from storage. */
let loaded = false;

/** Track whether there are unsaved changes since last persist. */
let dirty = false;

/** True while a persistence write is in flight. */
let persistInProgress = false;

/** Buffer for registrations that arrive before init completes. */
let preInitBuffer: Array<{ hashedId: string; screenName: string }> | null = [];

/**
 * Evict the oldest entries when the map exceeds MAX_ENTRIES.
 * Removes the oldest EVICTION_RATIO fraction of entries.
 */
function evictOldest(): void {
  if (memoryMap.size <= MAX_ENTRIES) return;

  const evictCount = Math.ceil(MAX_ENTRIES * EVICTION_RATIO);
  const toRemove = insertionOrder.splice(0, evictCount);

  for (const key of toRemove) {
    memoryMap.delete(key);
  }

  dirty = true;
  console.log(LOG_PREFIX, `Evicted ${toRemove.length} oldest entries, ${memoryMap.size} remaining`);
}

/**
 * Load the mapping from chrome.storage.local into memory.
 */
export async function initHandleResolver(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to load mappings from storage:', chrome.runtime.lastError.message);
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
        console.log(LOG_PREFIX, 'Loaded', memoryMap.size, 'hash-to-handle mappings from storage');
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
 * Merge any registrations that arrived before init completed.
 */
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

/**
 * Register a mapping from a hashed author ID to a raw screen name.
 * Called during observation pseudonymization when both values are available.
 *
 * If called before init completes, the registration is buffered and merged
 * after init finishes.
 *
 * @param hashedId - The HMAC-SHA256 hex hash of the author ID (64 chars).
 * @param screenName - The raw screen name / handle (will be lowercased).
 */
export function registerMapping(hashedId: string, screenName: string): void {
  // Buffer registrations until init has completed
  if (!loaded) {
    preInitBuffer?.push({ hashedId, screenName });
    return;
  }

  const normalised = screenName.toLowerCase();
  const existing = memoryMap.get(hashedId);
  if (existing === normalised) return; // Already stored, no change

  // If updating an existing key, remove it from its old position in insertionOrder
  // so it moves to the end (treated as "newest").
  if (existing !== undefined) {
    const idx = insertionOrder.indexOf(hashedId);
    if (idx !== -1) insertionOrder.splice(idx, 1);
  }

  memoryMap.set(hashedId, normalised);
  insertionOrder.push(hashedId);
  dirty = true;

  // Evict oldest entries if we exceed the cap
  evictOldest();
}

/**
 * Resolve a hashed author ID to its raw screen name.
 * Returns null if the resolver has not finished initializing or the hash is unknown.
 *
 * @param hashedId - The HMAC-SHA256 hex hash of the author ID (64 chars).
 * @returns The lowercase screen name, or null if not found / not ready.
 */
export function resolveHandle(hashedId: string): string | null {
  if (!loaded) return null;
  return memoryMap.get(hashedId) ?? null;
}

/**
 * Resolve multiple hashed author IDs to screen names in bulk.
 * Returns an empty map if the resolver has not finished initializing.
 *
 * @param hashedIds - Array of HMAC-SHA256 hex hashes.
 * @returns Map of hashedId -> lowercase screen name (only includes resolved entries).
 */
export function resolveHandlesBulk(hashedIds: string[]): Map<string, string> {
  const result = new Map<string, string>();
  if (!loaded) return result;

  for (const id of hashedIds) {
    const handle = memoryMap.get(id);
    if (handle) {
      result.set(id, handle);
    }
  }
  return result;
}

/**
 * Persist the in-memory mapping to chrome.storage.local.
 * Only writes if there are unsaved changes (dirty flag).
 *
 * Uses a persistInProgress guard to ensure the dirty flag is not cleared
 * prematurely when a new registration arrives during persistence.
 */
export async function persistMappings(): Promise<void> {
  if (!dirty || persistInProgress) return;

  persistInProgress = true;

  // Snapshot the current dirty state before the async write. Any new
  // registrations that arrive during the write will set dirty = true again,
  // and the flag will NOT be cleared after the write completes.
  dirty = false;

  const obj: Record<string, string> = Object.fromEntries(memoryMap);
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: obj }, () => {
      persistInProgress = false;

      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to persist mappings:', chrome.runtime.lastError.message);
        // Mark dirty again so the next persist attempt retries
        dirty = true;
      }

      resolve();
    });
  });
}

/**
 * Get the current number of stored mappings (for diagnostics).
 */
export function getResolverStats(): { count: number; loaded: boolean; dirty: boolean } {
  return {
    count: memoryMap.size,
    loaded,
    dirty,
  };
}
