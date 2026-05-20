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

/** In-memory map: HMAC-hashed author_id (64 hex chars) -> lowercase screen_name. */
let memoryMap: Map<string, string> = new Map();

/** Track whether the map has been loaded from storage. */
let loaded = false;

/** Track whether there are unsaved changes since last persist. */
let dirty = false;

/**
 * Load the mapping from chrome.storage.local into memory.
 */
export async function initHandleResolver(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      const stored = result[STORAGE_KEY];
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        const entries = Object.entries(stored as Record<string, string>);
        memoryMap = new Map(entries);
        console.log(LOG_PREFIX, 'Loaded', memoryMap.size, 'hash-to-handle mappings from storage');
      } else {
        memoryMap = new Map();
      }
      loaded = true;
      dirty = false;
      resolve();
    });
  });
}

/**
 * Register a mapping from a hashed author ID to a raw screen name.
 * Called during observation pseudonymization when both values are available.
 *
 * @param hashedId - The HMAC-SHA256 hex hash of the author ID (64 chars).
 * @param screenName - The raw screen name / handle (will be lowercased).
 */
export function registerMapping(hashedId: string, screenName: string): void {
  const normalised = screenName.toLowerCase();
  const existing = memoryMap.get(hashedId);
  if (existing === normalised) return; // Already stored, no change

  memoryMap.set(hashedId, normalised);
  dirty = true;
}

/**
 * Resolve a hashed author ID to its raw screen name.
 *
 * @param hashedId - The HMAC-SHA256 hex hash of the author ID (64 chars).
 * @returns The lowercase screen name, or null if not found.
 */
export function resolveHandle(hashedId: string): string | null {
  return memoryMap.get(hashedId) ?? null;
}

/**
 * Resolve multiple hashed author IDs to screen names in bulk.
 *
 * @param hashedIds - Array of HMAC-SHA256 hex hashes.
 * @returns Map of hashedId -> lowercase screen name (only includes resolved entries).
 */
export function resolveHandlesBulk(hashedIds: string[]): Map<string, string> {
  const result = new Map<string, string>();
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
 */
export async function persistMappings(): Promise<void> {
  if (!dirty) return;

  const obj: Record<string, string> = Object.fromEntries(memoryMap);
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: obj }, () => {
      dirty = false;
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
