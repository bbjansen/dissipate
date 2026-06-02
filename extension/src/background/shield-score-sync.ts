/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import type { SqliteDriver as LocalSQLiteStore } from '../storage/sqlite/driver';

const LOG_PREFIX = '[Shield Score Sync]';
const SYNC_ALARM_NAME = 'dissipate_shield_score_sync';
const SYNC_INTERVAL_MINUTES = 5;
const LAST_SCORE_SYNC_KEY = 'dissipate_shield_last_score_sync';

/** Maximum number of pages to fetch before breaking out of the pagination loop. */
const MAX_PAGES = 50;

/** Guards against concurrent sync calls. */
let syncInProgress = false;

interface AccountScoreItem {
  author_id_hash: string;
  automation_score: number | null;
  coordination_score: number | null;
  updated_at: string;
}

interface AccountScoresResponse {
  accounts: AccountScoreItem[];
  cursor: string | null;
}

/** Lazy reference to the SQLite store -- set by initShieldScoreSync. */
let storeRef: (() => Promise<LocalSQLiteStore>) | null = null;

/**
 * Fetch enriched account scores from the server and upsert into local accounts table.
 * Paginates through all results using cursor.
 */
async function syncScoresFromApi(): Promise<void> {
  if (!storeRef) {
    console.warn(LOG_PREFIX, 'Store not initialized -- skipping sync');
    return;
  }

  if (syncInProgress) {
    console.log(LOG_PREFIX, 'Sync already in progress -- skipping');
    return;
  }

  syncInProgress = true;
  try {
    await doSyncScoresFromApi();
  } finally {
    syncInProgress = false;
  }
}

async function doSyncScoresFromApi(): Promise<void> {
  const configManager = new ConfigManager();
  const jwtToken = await configManager.getJwtToken();
  if (!jwtToken) {
    console.log(LOG_PREFIX, 'No JWT -- skipping score sync');
    return;
  }

  const tier = await configManager.getTier();
  if (tier < 2) {
    console.log(LOG_PREFIX, 'Tier', tier, '-- skipping score sync');
    return;
  }

  const apiBaseUrl = await configManager.getApiBaseUrl();

  // Read last sync timestamp
  const syncData = await new Promise<Record<string, unknown>>((resolve) => {
    chrome.storage.local.get({ [LAST_SCORE_SYNC_KEY]: null }, (result) => {
      if (chrome.runtime.lastError) {
        console.error(LOG_PREFIX, 'Failed to read last sync timestamp:', chrome.runtime.lastError.message);
      }
      resolve(result);
    });
  });
  const since = (syncData[LAST_SCORE_SYNC_KEY] as string) ?? new Date(0).toISOString();

  let cursor: string | null = null;
  let totalUpserted = 0;
  let pagesFetched = 0;

  try {
    const store = await storeRef!();

    // Paginate through all results
    do {
      const params = new URLSearchParams({ since });
      if (cursor) params.set('cursor', cursor);

      const url = `${apiBaseUrl}/v1/shield/account-scores?${params.toString()}`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${jwtToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.status === 401) {
        console.warn(LOG_PREFIX, 'JWT expired -- clearing token');
        await configManager.clearJwtToken();
        return;
      }

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        console.error(LOG_PREFIX, 'API error:', response.status, text.slice(0, 200));
        return;
      }

      const data = await response.json() as AccountScoresResponse;
      const accounts = data.accounts ?? [];

      // Upsert enriched scores into local accounts table.
      // Score resolution: max(local, server) -- conservative approach.
      // The server returns platform_author_id which maps to author_id_hash
      // on the extension side (both are HMAC'd).
      for (const account of accounts) {
        await store.run(
          `UPDATE accounts SET
             automation_score = MAX(COALESCE(automation_score, 0), ?),
             coordination_score = MAX(COALESCE(coordination_score, 0), ?)
           WHERE author_id_hash = ?`,
          [
            account.automation_score ?? 0,
            account.coordination_score ?? 0,
            account.author_id_hash,
          ],
        );
        totalUpserted++;
      }

      cursor = data.cursor;
      pagesFetched++;

      if (pagesFetched >= MAX_PAGES) {
        console.warn(LOG_PREFIX, 'Reached max pages limit (', MAX_PAGES, ') -- stopping pagination');
        break;
      }
    } while (cursor !== null);

    // Update last sync timestamp
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [LAST_SCORE_SYNC_KEY]: new Date().toISOString() }, () => {
        if (chrome.runtime.lastError) {
          console.error(LOG_PREFIX, 'Failed to save last sync timestamp:', chrome.runtime.lastError.message);
        }
        resolve();
      });
    });

    if (totalUpserted > 0) {
      console.log(LOG_PREFIX, 'Synced', totalUpserted, 'account scores from server');
    }
  } catch (err) {
    console.error(LOG_PREFIX, 'Score sync failed:', err);
  }
}

/**
 * Initialize the Shield score sync system.
 * @param getStore -- async getter for the LocalSQLiteStore (lazy init).
 */
export function initShieldScoreSync(getStore: () => Promise<LocalSQLiteStore>): void {
  storeRef = getStore;

  // Set up periodic sync via chrome.alarms
  chrome.alarms.create(SYNC_ALARM_NAME, {
    delayInMinutes: 0.5,  // First sync ~30 seconds after startup
    periodInMinutes: SYNC_INTERVAL_MINUTES,
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM_NAME) {
      syncScoresFromApi();
    }
  });

  // Sync immediately on login
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes['dissipate_jwt_token']?.newValue) {
      syncScoresFromApi();
    }
  });
}

/**
 * Force an immediate score sync (e.g., from popup or dashboard).
 */
export function forceScoreSync(): void {
  syncScoresFromApi();
}
