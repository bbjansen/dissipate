/* eslint-disable no-restricted-syntax -- score-sync persists sync timestamps to chrome.storage.local; no typed KV namespace covers these operational timestamps */
/**
 * Shield score sync — WS message decoder + API-based score sync.
 *
 * Subscribes to incoming WebSocket messages from the sync module's ws-client
 * and routes `shield_alert` messages into the score-cache and chrome.storage
 * broadcast. Also provides API-based score sync (pagination) from
 * /v1/shield/account-scores.
 *
 * The wsClient is injected as a parameter to avoid a hard import-time
 * dependency on the sync module (which may be initialized later at the
 * composition root in Phase 6).
 *
 * Ported from:
 *  - background/shield-score-sync.ts  (API sync + alarm setup)
 *  - background/shield-ws.ts          (shield_alert decode path)
 */

/// <reference types="chrome"/>

import { bulkSet } from './score-cache';
import type { WsMessage, ShieldAlertMessage } from './types';

const LOG_PREFIX = '[Shield ScoreSync]';
const SYNC_ALARM_NAME = 'dissipate_shield_score_sync';
const SYNC_INTERVAL_MINUTES = 5;
const LAST_SCORE_SYNC_KEY = 'dissipate_shield_last_score_sync';

// ── WS client contract ─────────────────────────────────────────────────────

/**
 * Minimal interface we need from the sync module's ws-client.
 * Injected at call-time so we never hard-import at module load.
 *
 * Matches the structural signature of sync's WsClient.onMessage. Tests can
 * stub by passing raw JSON strings via a wrapper that fans the string out
 * as a parsed object before invoking the callback.
 */
export interface WsClient {
  onMessage(handler: (msg: { type: string; [key: string]: unknown }) => void): () => void;
}

// ── Shield alert decode ────────────────────────────────────────────────────

function decodeShieldMessage(msgOrRaw: { type: string; [key: string]: unknown } | string): WsMessage | null {
  if (typeof msgOrRaw === 'string') {
    try {
      return JSON.parse(msgOrRaw) as WsMessage;
    } catch {
      return null;
    }
  }
  return msgOrRaw as unknown as WsMessage;
}

function handleShieldAlert(alert: ShieldAlertMessage): void {
  console.log(LOG_PREFIX, 'Received alert:', alert.alert_type, alert.severity);

  // Broadcast to open dashboard tabs via storage
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set({
      dissipate_broadcast: {
        type: 'dissipate:shield-alert',
        alert,
        ts: Date.now(),
      },
    });
  }
}

// ── API-based score sync ───────────────────────────────────────────────────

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

interface StoreRef {
  run(sql: string, params?: unknown[]): Promise<unknown>;
}

const MAX_PAGES = 50;

let storeRef: (() => Promise<StoreRef>) | null = null;
let syncInProgress = false;

async function syncScoresFromApi(configManager: ConfigManagerLike): Promise<void> {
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
    await doSyncScores(configManager);
  } finally {
    syncInProgress = false;
  }
}

async function doSyncScores(configManager: ConfigManagerLike): Promise<void> {
  const jwtToken = await configManager.getJwtToken();
  if (!jwtToken) {
    console.log(LOG_PREFIX, 'No JWT -- skipping score sync');
    return;
  }

  const tier = await configManager.getTier();
  if (tier < 2) {
    console.log(LOG_PREFIX, 'Tier', tier, '-- skipping score sync (requires tier 2+)');
    return;
  }

  const apiBaseUrl = await configManager.getApiBaseUrl();

  const since = await readLastSyncTimestamp();

  let cursor: string | null = null;
  let totalUpserted = 0;
  let pagesFetched = 0;

  try {
    const store = await storeRef!();

    do {
      const params = new URLSearchParams({ since });
      if (cursor) params.set('cursor', cursor);

      const url = `${apiBaseUrl}/v1/shield/account-scores?${params.toString()}`;
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${jwtToken}`,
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

      const data = (await response.json()) as AccountScoresResponse;
      const accounts = data.accounts ?? [];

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
        console.warn(LOG_PREFIX, 'Reached max pages (', MAX_PAGES, ') -- stopping');
        break;
      }
    } while (cursor !== null);

    await writeLastSyncTimestamp();

    if (totalUpserted > 0) {
      console.log(LOG_PREFIX, 'Synced', totalUpserted, 'account scores');
    }
  } catch (err) {
    console.error(LOG_PREFIX, 'Score sync failed:', err);
  }
}

// ── Timestamp helpers ──────────────────────────────────────────────────────

function readLastSyncTimestamp(): Promise<string> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) {
      resolve(new Date(0).toISOString());
      return;
    }
    chrome.storage.local.get({ [LAST_SCORE_SYNC_KEY]: null }, (result) => {
      resolve((result[LAST_SCORE_SYNC_KEY] as string) ?? new Date(0).toISOString());
    });
  });
}

function writeLastSyncTimestamp(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) {
      resolve();
      return;
    }
    chrome.storage.local.set({ [LAST_SCORE_SYNC_KEY]: new Date().toISOString() }, () => resolve());
  });
}

// ── ConfigManager minimal interface (injected) ─────────────────────────────

export interface ConfigManagerLike {
  getJwtToken(): Promise<string | null>;
  getTier(): Promise<number>;
  getApiBaseUrl(): Promise<string>;
  clearJwtToken(): Promise<void>;
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Start the shield score sync system.
 *
 * @param wsClient     - Injected ws-client from `../sync/ws-client`.
 * @param configManager - Injected config manager.
 * @param getStore     - Async getter for the local SQLite store.
 */
export function startShieldScoreSync(
  wsClient: WsClient,
  configManager: ConfigManagerLike,
  getStore: () => Promise<StoreRef>,
): void {
  storeRef = getStore;

  // Subscribe to WS messages — handle shield_alert events
  wsClient.onMessage((parsed: { type: string; [key: string]: unknown }) => {
    const msg = decodeShieldMessage(parsed);
    if (!msg) return;

    if (msg.type === 'shield_alert' && msg.payload) {
      handleShieldAlert(msg.payload);

      // Merge the alerted account into the in-memory cache as a new entry
      const { metadata, severity } = msg.payload as ShieldAlertMessage & { severity: import('./types').ShieldSeverity };
      if (metadata?.scores) {
        // Build a minimal cache entry so the overlay can pick it up immediately
        // The full entry will be refreshed on next shield-cache sync
        const entityId = msg.payload.entity_id;
        if (entityId) {
          bulkSet({
            [entityId.toLowerCase()]: {
              s: severity,
              a: metadata.scores.automation,
              c: metadata.scores.coordination,
              r: msg.payload.body ?? '',
              cam: msg.payload.metadata?.campaign_id ? [msg.payload.metadata.campaign_id] : [],
            },
          });
        }
      }
    }
  });

  // Set up periodic alarm sync
  if (typeof chrome !== 'undefined' && chrome.alarms) {
    chrome.alarms.create(SYNC_ALARM_NAME, {
      delayInMinutes: 0.5,
      periodInMinutes: SYNC_INTERVAL_MINUTES,
    });

    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === SYNC_ALARM_NAME) {
        syncScoresFromApi(configManager);
      }
    });
  }

  // Sync immediately on login
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes['dissipate_jwt_token']?.newValue) {
        syncScoresFromApi(configManager);
      }
    });
  }
}

/**
 * Force an immediate score sync (e.g., from popup or dashboard).
 */
export function forceShieldScoreSync(configManager: ConfigManagerLike): void {
  syncScoresFromApi(configManager);
}
