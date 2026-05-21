/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { resolveHandlesBulk } from './handle-resolver';
import type {
  FlaggedAccountCache,
  FlaggedAccountCacheEntry,
  FlaggedAccount,
  ShieldCacheResponse,
  ShieldCacheBulkResponse,
} from '../shared/types/shield.types';

const LOG_PREFIX = '[Shield Cache]';
const CACHE_STORAGE_KEY = 'dissipate_flagged_accounts';
const CACHE_LAST_SYNC_KEY = 'dissipate_shield_cache_last_sync';
const SYNC_ALARM_NAME = 'dissipate_shield_cache_sync';
const SYNC_INTERVAL_MINUTES = 5;

/** In-memory cache for fast lookups (avoids async chrome.storage.local.get on every check). */
let memoryCache: FlaggedAccountCache = {};
let memoryCacheLoaded = false;

/** Guards against concurrent sync calls. */
let syncInProgress = false;

/** Epoch ms of last successful sync — used for staleness checks. */
let lastSyncedAt = 0;

/** Staleness threshold: trigger a background sync if cache is older than 30 min. */
const STALENESS_THRESHOLD_MS = 30 * 60 * 1000;

/**
 * Load the cache from chrome.storage.local into memory.
 */
async function loadCacheFromStorage(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([CACHE_STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to load cache from storage:', chrome.runtime.lastError.message);
        memoryCacheLoaded = true;
        resolve();
        return;
      }
      const stored = result[CACHE_STORAGE_KEY];
      if (stored && typeof stored === 'object') {
        memoryCache = stored as FlaggedAccountCache;
      } else {
        memoryCache = {};
      }
      memoryCacheLoaded = true;
      resolve();
    });
  });
}

/**
 * Persist the in-memory cache to chrome.storage.local.
 */
async function saveCacheToStorage(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.set({
      [CACHE_STORAGE_KEY]: memoryCache,
      [CACHE_LAST_SYNC_KEY]: new Date().toISOString(),
    }, () => {
      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to save cache to storage:', chrome.runtime.lastError.message);
      }
      resolve();
    });
  });
}

/**
 * Convert a full FlaggedAccount from the API into a compact cache entry.
 */
function toCompactEntry(account: FlaggedAccount): FlaggedAccountCacheEntry {
  return {
    s: account.severity,
    a: account.automation_score,
    c: account.coordination_score,
    r: account.reason_summary,
    cam: account.campaign_ids,
  };
}

/**
 * Fetch the flagged accounts list from the API and update the cache.
 *
 * - Authenticated (has JWT): calls /v1/radar/threats (personal + global, top 200)
 * - Unauthenticated (no JWT): calls /v1/radar/threats/global (global only, top 50)
 *
 * This ensures the overlay always has data regardless of auth state,
 * so Tier 1 users get basic protection without a graph sync.
 */
async function syncFromApi(): Promise<void> {
  if (syncInProgress) {
    console.log(LOG_PREFIX, 'Sync already in progress — skipping');
    return;
  }

  syncInProgress = true;
  try {
    const configManager = new ConfigManager();

    const shieldEnabled = await configManager.getShieldEnabled();
    if (!shieldEnabled) {
      console.log(LOG_PREFIX, 'Shield disabled — skipping cache sync');
      return;
    }

    const apiBaseUrl = await configManager.getApiBaseUrl();
    const jwtToken = await configManager.getJwtToken();

    // Choose endpoint based on auth state
    let url = jwtToken
      ? `${apiBaseUrl}/v1/radar/threats`
      : `${apiBaseUrl}/v1/radar/threats/global`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (jwtToken) {
      headers['Authorization'] = `Bearer ${jwtToken}`;
    }

    console.log(LOG_PREFIX, 'Syncing flagged accounts from', url);
    let response = await fetch(url, { headers });

    // On 401, clear the token and retry once with the global endpoint.
    // No recursion — a single direct retry with the public endpoint.
    if (response.status === 401) {
      console.warn(LOG_PREFIX, 'JWT expired or invalid — clearing token, falling back to global');
      await configManager.clearJwtToken();

      url = `${apiBaseUrl}/v1/radar/threats/global`;
      delete headers['Authorization'];

      console.log(LOG_PREFIX, 'Retrying with global endpoint:', url);
      response = await fetch(url, { headers });
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      console.error(LOG_PREFIX, 'API error:', response.status, text.slice(0, 200));
      return;
    }

    const data = await response.json() as { accounts: FlaggedAccount[] };
    const accounts = data.accounts ?? [];

    // Rebuild the cache from scratch (full replace, not merge).
    // The API returns HMAC-hashed author IDs in the `handle` field.
    // Resolve each hash to a raw screen name using the local handle resolver
    // so the overlay content script can match by DOM-visible handles.
    const hashes = accounts.map(a => a.handle);
    const resolved = resolveHandlesBulk(hashes);

    const newCache: FlaggedAccountCache = {};
    let resolvedCount = 0;
    let unresolvedCount = 0;

    for (const account of accounts) {
      const screenName = resolved.get(account.handle);
      if (screenName) {
        // Resolved: cache under the screen name for direct DOM matching
        newCache[screenName] = toCompactEntry(account);
        resolvedCount++;
      } else {
        // Unresolved: the extension hasn't seen this account yet.
        // Store under the raw hash as a fallback -- these entries won't match
        // in the DOM overlay but will be available if the account is observed later.
        newCache[account.handle.toLowerCase()] = toCompactEntry(account);
        unresolvedCount++;
      }
    }

    memoryCache = newCache;
    lastSyncedAt = Date.now();
    await saveCacheToStorage();

    console.log(
      LOG_PREFIX,
      'Cache synced:',
      Object.keys(memoryCache).length,
      'flagged accounts (',
      resolvedCount, 'resolved,',
      unresolvedCount, 'unresolved hashes)',
    );
  } catch (err) {
    console.error(LOG_PREFIX, 'Sync failed:', err);
  } finally {
    syncInProgress = false;
  }
}

/**
 * Look up a single handle (lowercased) in the cache.
 */
export function checkAccount(handle: string): ShieldCacheResponse {
  // If the cache is stale (>30 min since last sync), trigger a background sync.
  if (lastSyncedAt > 0 && Date.now() - lastSyncedAt > STALENESS_THRESHOLD_MS) {
    syncFromApi();
  }

  const entry = memoryCache[handle.toLowerCase()] ?? null;
  return {
    flagged: entry !== null,
    entry,
  };
}

/**
 * Look up multiple handles (lowercased) in the cache (batch query).
 */
export function checkAccountsBulk(handles: string[]): ShieldCacheBulkResponse {
  const results: Record<string, FlaggedAccountCacheEntry> = {};
  for (const handle of handles) {
    const key = handle.toLowerCase();
    const entry = memoryCache[key];
    if (entry) {
      results[key] = entry;
    }
  }
  return { results };
}

/**
 * Get cache statistics for UI/debugging.
 */
export function getCacheStats(): { count: number; loaded: boolean } {
  return {
    count: Object.keys(memoryCache).length,
    loaded: memoryCacheLoaded,
  };
}

/**
 * Force an immediate cache sync (e.g., after user logs in).
 */
export function forceCacheSync(): void {
  syncFromApi();
}

/**
 * Initialize the Shield cache system.
 * - Loads existing cache from storage
 * - Sets up a chrome.alarm for periodic sync
 * - Performs an immediate sync
 */
export async function initShieldCache(): Promise<void> {
  // Load existing cache from storage before setting up sync
  await loadCacheFromStorage();
  console.log(LOG_PREFIX, 'Loaded', Object.keys(memoryCache).length, 'cached flagged accounts');

  // Set up periodic sync via chrome.alarms (survives service worker restarts)
  chrome.alarms.create(SYNC_ALARM_NAME, {
    delayInMinutes: 0.1,  // First sync ~6 seconds after startup
    periodInMinutes: SYNC_INTERVAL_MINUTES,
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM_NAME) {
      syncFromApi();
    }
  });

  // React to auth changes — sync immediately on login
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes['dissipate_jwt_token']?.newValue) {
      // User just logged in — sync immediately
      syncFromApi();
    }
  });
}
