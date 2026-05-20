/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { importHmacKey, hmacHex, sha256Hex } from '../shared/crypto/hmac';
import type { RawObservation, StoredObservation } from '../shared/types/observation.types';
import type { FlaggedAccountCacheEntry, ShieldSeverity } from '../shared/types/shield.types';
import { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';
import { LocalObservationRepo } from '../repositories/local-observation.repo';
import { LocalAccountRepo } from '../repositories/local-account.repo';
import { initShieldWs, getShieldWsStatus, reconnectShieldWs } from './shield-ws';
import {
  initShieldCache,
  checkAccount,
  checkAccountsBulk,
  getCacheStats,
  forceCacheSync,
} from './shield-cache';
import {
  initFilterAuditTable,
  insertAuditEvents,
  getAuditStats,
  getUnsentAuditEvents,
  pruneOldAuditEvents,
} from './shield-audit';
import type { AuditEvent } from './shield-audit';
import { initShieldScoreSync, forceScoreSync } from './shield-score-sync';
import {
  initHandleResolver,
  registerMapping,
  persistMappings,
  getResolverStats,
} from './handle-resolver';

// MV3 Service Workers terminate after ~30s of inactivity.
// chrome.alarms is the only reliable keep-alive mechanism.
const KEEPALIVE_ALARM = 'dissipate_keepalive';
const AUDIT_SYNC_ALARM = 'dissipate_shield_audit_sync';
const AUDIT_LAST_SYNC_KEY = 'dissipate_shield_audit_last_sync';

chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // No-op: alarm wakes the SW.
  }
});

// Lazy-initialized SQLite repos — opened on first use, not at SW startup.
// MV3 SWs lose all in-memory state on restart, so we check actual
// variable state, not just the promise, to detect stale initialization.
let sqliteStore: LocalSQLiteStore | null = null;
let obsRepo: LocalObservationRepo | null = null;
let accountRepo: LocalAccountRepo | null = null;
let storeInitPromise: Promise<void> | null = null;

async function getRepos(): Promise<{ obsRepo: LocalObservationRepo; accountRepo: LocalAccountRepo }> {
  // Fast path: already initialized and still alive
  if (sqliteStore && obsRepo && accountRepo) {
    return { obsRepo, accountRepo };
  }

  // Reset promise if variables are null (SW restarted after previous init)
  if (storeInitPromise && (!sqliteStore || !obsRepo || !accountRepo)) {
    storeInitPromise = null;
  }

  if (!storeInitPromise) {
    storeInitPromise = (async () => {
      sqliteStore = await LocalSQLiteStore.open();
      obsRepo = new LocalObservationRepo(sqliteStore);
      accountRepo = new LocalAccountRepo(sqliteStore);
    })();
  }
  await storeInitPromise;
  return { obsRepo: obsRepo!, accountRepo: accountRepo! };
}

async function getStore(): Promise<LocalSQLiteStore> {
  await getRepos(); // ensures initialization
  return sqliteStore!;
}

// Dev-only: seed the test collector hash on first install.
const DEV_COLLECTOR_HASH = 'test-collector-dev-key-hash-64chars-xxxxxxxxxxxxxxxxxxxxxxxxxx';

chrome.runtime.onInstalled.addListener(async () => {
  await ensureHmacKey().catch(console.error);
  await ensureDevCollectorHash().catch(console.error);
  await ensureInterceptorRegistered().catch(console.error);
  console.log('[Dissipate] Extension installed/updated — HMAC key, collector hash, interceptor registered');
});

// Also ensure prerequisites on every SW startup (MV3 restarts frequently)
ensureHmacKey().catch(console.error);
ensureInterceptorRegistered().catch(console.error);

// Initialize Shield subsystems (WebSocket + cache + handle resolver)
initShieldWs();
initHandleResolver().then(() => {
  // Initialize cache after resolver is loaded so hash resolution works on first sync
  initShieldCache();
});

// Initialize filter audit table (runs migration)
getStore().then((store) => {
  initFilterAuditTable(store);
}).catch(console.error);

// Initialize score sync (Tier 2/3 enrichment)
initShieldScoreSync(getStore);

// Set up periodic audit event upload to server (Tier 2/3)
chrome.alarms.create(AUDIT_SYNC_ALARM, {
  delayInMinutes: 2,
  periodInMinutes: 15,
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUDIT_SYNC_ALARM) {
    syncAuditEventsToServer();
  }
});

// Register the MAIN world fetch interceptor via chrome.scripting.
// This bypasses the page's CSP — unlike <script> tag injection, Chrome
// injects the file directly into V8 without consulting the page's policy.
// The registration is persistent; duplicates are silently ignored.
async function ensureInterceptorRegistered(): Promise<void> {
  try {
    await chrome.scripting.registerContentScripts([{
      id: 'dissipate-main-world-interceptor',
      matches: ['*://x.com/*', '*://twitter.com/*'],
      js: ['content-scripts/interceptor.js'],
      world: 'MAIN',
      runAt: 'document_start',
      persistAcrossSessions: true,
    }]);
    console.log('[DISSIPATE SW] Main world interceptor registered');
  } catch (err) {
    const msg = String(err);
    if (msg.includes('Duplicate script ID') || msg.includes('already registered')) {
      console.log('[DISSIPATE SW] Interceptor already registered');
    } else {
      console.error('[DISSIPATE SW] Failed to register interceptor:', err);
    }
  }
}

async function ensureDevCollectorHash(): Promise<void> {
  const configManager = new ConfigManager();
  const existing = await configManager.getCollectorHash();
  if (!existing) {
    await configManager.setCollectorHash(DEV_COLLECTOR_HASH);
    console.log('[Dissipate SW] Dev collector hash initialized');
  }
}

async function ensureHmacKey(): Promise<void> {
  const configManager = new ConfigManager();
  const bytes = await configManager.getHmacKeyBytes();
  if (!bytes) {
    const key = await crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']
    );
    const exported = await crypto.subtle.exportKey('raw', key);
    await configManager.setHmacKeyBytes(exported as ArrayBuffer);
  }
}

async function pseudonymize(raw: RawObservation, hmacKey: CryptoKey): Promise<StoredObservation> {
  const [post_id_hash, author_id_hash, text_hash, ...urlHashes] = await Promise.all([
    hmacHex(raw.platform_post_id.toLowerCase(), hmacKey),
    hmacHex(raw.platform_author_id.toLowerCase(), hmacKey),
    sha256Hex(raw.raw_text),
    ...raw.urls.map(u => hmacHex(u, hmacKey)),
  ]);
  const reply_to_id_hash = raw.reply_to_id
    ? await hmacHex(raw.reply_to_id.toLowerCase(), hmacKey) : null;
  const repost_of_id_hash = raw.repost_of_id
    ? await hmacHex(raw.repost_of_id.toLowerCase(), hmacKey) : null;

  const textExcerpt = raw.raw_text ? raw.raw_text.slice(0, 280) : null;

  return {
    platform: raw.platform,
    post_id_hash,
    author_id_hash,
    observed_at: raw.observed_at,
    obs_type: raw.obs_type,
    text_hash,
    text_length: raw.text_length,
    text_excerpt: textExcerpt,
    language: raw.language ?? null,
    likes: raw.likes, reposts: raw.reposts, replies: raw.replies,
    quotes: raw.quotes, views: raw.views, bookmarks: raw.bookmarks,
    has_url: raw.has_url, has_media: raw.has_media,
    media_count: raw.media_count,
    hashtags: raw.hashtags,
    urls_hashed: urlHashes,
    cascade_depth: raw.cascade_depth,
    reply_to_id_hash,
    repost_of_id_hash,
    conversation_id: raw.conversation_id ?? null,
    source_app: raw.source_app ?? null,
    possibly_sensitive: raw.possibly_sensitive ?? null,
    media_keys: raw.media_keys ?? [],
    media_urls: raw.media_urls ?? [],
    account_creation_date: raw.account_creation_date ?? null,
    followers: raw.followers ?? null,
    following: raw.following ?? null,
    location: raw.location ?? null,
    bot_score: null,
    session_id: raw.collector_session_id,
  };
}

async function syncAuditEventsToServer(): Promise<void> {
  try {
    const configManager = new ConfigManager();
    const tier = await configManager.getTier();
    if (tier < 2) return;

    const jwtToken = await configManager.getJwtToken();
    if (!jwtToken) return;

    const apiBaseUrl = await configManager.getApiBaseUrl();
    const store = await getStore();

    // Read last sync timestamp
    const syncData = await new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.local.get({ [AUDIT_LAST_SYNC_KEY]: new Date(0).toISOString() }, resolve);
    });
    const since = (syncData[AUDIT_LAST_SYNC_KEY] as string) ?? new Date(0).toISOString();

    const events = await getUnsentAuditEvents(store, since, 100);
    if (events.length === 0) return;

    const response = await fetch(`${apiBaseUrl}/v1/shield/audit`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${jwtToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events }),
    });

    if (response.ok) {
      // Record the timestamp of the last synced event
      const lastEvent = events[events.length - 1];
      if (lastEvent) {
        await new Promise<void>((resolve) => {
          chrome.storage.local.set({ [AUDIT_LAST_SYNC_KEY]: lastEvent.created_at }, resolve);
        });
      }
      console.log('[Shield Audit Sync] Uploaded', events.length, 'audit events');
    } else if (response.status === 401) {
      await configManager.clearJwtToken();
    } else {
      console.warn('[Shield Audit Sync] Upload failed:', response.status);
    }

    // Prune old local events periodically
    await pruneOldAuditEvents(store);
  } catch (err) {
    console.warn('[Shield Audit Sync] Failed:', err);
  }
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  routeMessage(message as MessageEnvelope).then(sendResponse).catch(err => {
    sendResponse({ handled: false, error: String(err) });
  });
  return true; // Keep message channel open for async handlers
});

// Signal tier changes via chrome.storage — content scripts on dashboard pages
// listen for storage changes and forward to the page via postMessage.
function broadcastToDashboard(message: Record<string, unknown>): void {
  chrome.storage.local.set({ dissipate_broadcast: { ...message, ts: Date.now() } });
}

const EXTENSION_VERSION = '0.1.0';
const DEFAULT_DP_EPSILON = 0.5;

function updateBadge(alertCount: number): void {
  try {
    if (alertCount > 0) {
      chrome.action.setBadgeText({ text: alertCount > 99 ? '99+' : String(alertCount) });
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Badge API may not be available in all contexts
  }
}

async function fetchBackendAlertCount(): Promise<number> {
  try {
    const configManager = new ConfigManager();
    const apiBaseUrl = await configManager.getApiBaseUrl();
    const response = await fetch(`${apiBaseUrl}/v1/alerts?limit=1`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) return 0;
    const data = await response.json() as { meta?: { total?: number } };
    return data?.meta?.total ?? 0;
  } catch {
    return 0;
  }
}

async function refreshBadge(): Promise<void> {
  try {
    const store = await getStore();
    const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const rows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM (
        SELECT text_hash FROM observations
        WHERE observed_at >= ?
        GROUP BY text_hash
        HAVING COUNT(DISTINCT author_id_hash) > 1
      )`,
      [alertCutoff]
    );
    const localAlerts = rows[0]?.cnt ?? 0;
    const backendAlerts = await fetchBackendAlertCount();
    updateBadge(localAlerts + backendAlerts);
  } catch {
    // Non-critical — badge update is best-effort
  }
}

// Tier 1: Local only (no upload)
// Tier 2: Minimal — metadata only (timing, engagement, edges. No text content)
// Tier 3: Full — metadata + text for LLM enrichment + embeddings

async function uploadToApi(
  observations: StoredObservation[],
  collectorHash: string,
  apiBaseUrl: string,
  tier: 2 | 3 = 3,
): Promise<void> {
  const items = observations.map(obs => {
    // Identity & classification
    const item: Record<string, unknown> = {
      platform: obs.platform,
      platform_post_id: obs.post_id_hash,
      platform_author_id: obs.author_id_hash,
      observed_at: obs.observed_at,
      obs_type: obs.obs_type,
      dp_epsilon: DEFAULT_DP_EPSILON,
    };

    // Text metadata (always sent — needed for dedup and stats)
    item.text_hash = obs.text_hash;
    item.text_length = obs.text_length;
    item.language = obs.language;

    // Tier 3: full text for LLM enrichment + embeddings
    if (tier >= 3) {
      item.text_excerpt = obs.text_excerpt;
    }

    // Engagement metrics
    item.likes = obs.likes;
    item.reposts = obs.reposts;
    item.replies = obs.replies;
    item.quotes = obs.quotes;
    item.views = obs.views;
    item.bookmarks = obs.bookmarks;

    // Content signals
    item.has_url = obs.has_url;
    item.has_media = obs.has_media;
    item.media_count = obs.media_count;
    item.hashtags = obs.hashtags;
    item.urls = obs.urls_hashed;

    // Cascade / thread context
    item.cascade_depth = obs.cascade_depth;
    item.reply_to_id = obs.reply_to_id_hash;
    item.repost_of_id = obs.repost_of_id_hash;

    // Media URLs for stego/CLIP workers (all tiers — images are public CDN links)
    if (obs.media_urls?.length) {
      item.platform_data = { media: obs.media_urls.map(url => ({ url })) };
    }

    // Tier 3: extended metadata
    if (tier >= 3) {
      item.source_app = obs.source_app ?? undefined;
      item.conversation_id = obs.conversation_id ?? undefined;
      item.possibly_sensitive = obs.possibly_sensitive ?? undefined;
      item.media_keys = obs.media_keys?.length ? obs.media_keys : undefined;
      item.account_creation_date = obs.account_creation_date ?? undefined;
      item.followers = obs.followers ?? undefined;
      item.following = obs.following ?? undefined;
      item.location = obs.location ?? undefined;
    }

    return item;
  });

  const response = await fetch(`${apiBaseUrl}/v1/observations/batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': collectorHash,
    },
    body: JSON.stringify({ observations: items, extension_version: EXTENSION_VERSION, tier }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`API ${response.status}: ${text}`);
  }
}

export interface MessageEnvelope {
  type: string;
  payload: unknown;
}

export interface RoutingResult {
  handled: boolean;
  error?: string;
  data?: unknown;
}

export interface DebugStats {
  uniqueAuthors: number;
  duplicateObservations: number;
  dbSizeRows: number;
  hmacKeyPresent: boolean;
  collectorHashFull: string | null;
  apiBaseUrl: string;
  lastUploadError: string | null;
  storageBytes: number;
}

export interface ExtensionStats {
  totalObservations: number;
  todayObservations: number;
  weekObservations: number;
  topPlatforms: Array<{ platform: string; count: number }>;
  coordinationAlerts: number;
  backendAlerts: number;
  lastSyncTime: string | null;
  pendingSync: number;
  tier: 1 | 2 | 3;
  collectorHash: string | null;
  apiBaseUrl: string;
  extensionVersion: string;
  debug: boolean;
  debugStats: DebugStats | null;
}

/**
 * Check a handle against local SQLite data for co-action patterns.
 * Resolves the raw handle to an HMAC hash via the identity map, then
 * queries observations for suspicious signals (co-action participation,
 * high repost ratio, high URL ratio).
 *
 * Returns a compact cache entry if the account looks suspicious, null otherwise.
 */
async function checkAccountLocal(handle: string): Promise<FlaggedAccountCacheEntry | null> {
  const store = await getStore();
  const normalised = handle.toLowerCase();

  // Resolve handle → HMAC hash via the identity map
  const identityRows = await store.query<{ hash: string }>(
    `SELECT hash FROM debug_identity_map
     WHERE LOWER(raw_value) = ? AND field_type = 'author' LIMIT 1`,
    [normalised],
  );
  if (identityRows.length === 0) return null;
  const authorHash = identityRows[0]!.hash;

  // Fetch the account record
  const accountRows = await store.query<{
    obs_count: number;
    automation_score: number | null;
    coordination_score: number | null;
    first_seen_at: string;
  }>(
    'SELECT obs_count, automation_score, coordination_score, first_seen_at FROM accounts WHERE author_id_hash = ? LIMIT 1',
    [authorHash],
  );
  if (accountRows.length === 0) return null;
  const account = accountRows[0]!;

  // If server-synced scores exist and are meaningful, use them directly
  if ((account.automation_score ?? 0) >= 0.5 || (account.coordination_score ?? 0) >= 0.5) {
    const autoScore = account.automation_score ?? 0;
    const coordScore = account.coordination_score ?? 0;
    const maxScore = Math.max(autoScore, coordScore);
    let severity: ShieldSeverity = 'low';
    if (maxScore >= 0.9) severity = 'critical';
    else if (maxScore >= 0.7) severity = 'high';
    else if (maxScore >= 0.5) severity = 'medium';

    return {
      s: severity,
      a: autoScore,
      c: coordScore,
      r: 'Flagged by enriched account scores',
      cam: [],
    };
  }

  // Need at least 3 observations to derive local signals
  if (account.obs_count < 3) return null;

  // Check for co-action involvement: did this author post text that 3+ different
  // authors also posted within the last 24 hours?
  const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const coActionRows = await store.query<{ shared_text_count: number }>(
    `SELECT COUNT(*) as shared_text_count FROM (
       SELECT o.text_hash FROM observations o
       WHERE o.author_id_hash = ? AND o.observed_at >= ?
         AND o.text_hash IN (
           SELECT text_hash FROM observations
           WHERE observed_at >= ?
           GROUP BY text_hash
           HAVING COUNT(DISTINCT author_id_hash) >= 3
         )
       GROUP BY o.text_hash
     )`,
    [authorHash, alertCutoff, alertCutoff],
  );
  const sharedTextCount = coActionRows[0]?.shared_text_count ?? 0;

  // Calculate content pattern signals from recent observations
  const patternRows = await store.query<{
    total: number;
    reposts: number;
    with_url: number;
  }>(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN repost_of_id_hash IS NOT NULL THEN 1 ELSE 0 END) as reposts,
       SUM(CASE WHEN has_url = 1 THEN 1 ELSE 0 END) as with_url
     FROM observations
     WHERE author_id_hash = ? AND observed_at >= ?`,
    [authorHash, alertCutoff],
  );
  const patterns = patternRows[0];
  if (!patterns || patterns.total === 0) return null;

  const repostRatio = patterns.reposts / patterns.total;
  const urlRatio = patterns.with_url / patterns.total;

  // Scoring: combine co-action signals with content pattern heuristics
  let localAutoScore = 0;
  let localCoordScore = 0;
  const reasons: string[] = [];

  // Co-action is the strongest coordination signal
  if (sharedTextCount >= 3) {
    localCoordScore = 0.9;
    reasons.push(`${sharedTextCount} co-action texts`);
  } else if (sharedTextCount >= 1) {
    localCoordScore = 0.6;
    reasons.push(`${sharedTextCount} co-action text(s)`);
  }

  // High repost ratio suggests automation
  if (repostRatio >= 0.9 && patterns.total >= 5) {
    localAutoScore = Math.max(localAutoScore, 0.7);
    reasons.push(`${(repostRatio * 100).toFixed(0)}% reposts`);
  } else if (repostRatio >= 0.7 && patterns.total >= 5) {
    localAutoScore = Math.max(localAutoScore, 0.5);
    reasons.push(`${(repostRatio * 100).toFixed(0)}% reposts`);
  }

  // High URL ratio with many posts is a spam signal
  if (urlRatio >= 0.8 && patterns.total >= 5) {
    localAutoScore = Math.max(localAutoScore, 0.5);
    reasons.push(`${(urlRatio * 100).toFixed(0)}% URLs`);
  }

  // Only flag if we have meaningful signals
  const maxScore = Math.max(localAutoScore, localCoordScore);
  if (maxScore < 0.5) return null;

  let severity: ShieldSeverity = 'low';
  if (maxScore >= 0.9) severity = 'high';
  else if (maxScore >= 0.6) severity = 'medium';

  return {
    s: severity,
    a: localAutoScore,
    c: localCoordScore,
    r: `Local: ${reasons.join(', ')}`,
    cam: [],
  };
}

export async function routeMessage(message: MessageEnvelope): Promise<RoutingResult> {
  switch (message.type) {
    case 'OBSERVATION_BATCH': {
      const configManager = new ConfigManager();
      const keyBytes = await configManager.getHmacKeyBytes();
      console.log('[DISSIPATE D7] OBSERVATION_BATCH received, items:', (message.payload as RawObservation[]).length, '| hmacKey present:', !!keyBytes);
      if (!keyBytes) {
        console.warn('[DISSIPATE D7] HMAC key not set — initializing and retrying...');
        await ensureHmacKey();
        const retryKeyBytes = await configManager.getHmacKeyBytes();
        if (!retryKeyBytes) {
          console.error('[DISSIPATE D7] HMAC key still not available after init — dropping batch');
          return { handled: false };
        }
        // Fall through with the newly initialized key
        return routeMessage(message); // Retry with key now available
      }
      const hmacKey = await importHmacKey(keyBytes);
      const stored: StoredObservation[] = await Promise.all(
        (message.payload as RawObservation[]).map(r => pseudonymize(r, hmacKey))
      );

      // Always store author handle→hash mappings so the Shield overlay can
      // resolve raw handles to HMAC hashes for local data lookups (all tiers).
      // Post ID mappings are only stored in debug mode.
      try {
        const store = await getStore();
        const rawBatch = message.payload as RawObservation[];
        const debugEnabled = await configManager.getDebug();
        for (let i = 0; i < stored.length; i++) {
          const raw = rawBatch[i]!;
          const obs = stored[i]!;

          // Register hash→handle mapping for Shield overlay resolution.
          // This allows the shield cache to translate server-returned HMAC hashes
          // back to screen names that the content script can match in the DOM.
          registerMapping(obs.author_id_hash, raw.platform_author_id);

          await store.run(
            `INSERT OR IGNORE INTO debug_identity_map (hash, raw_value, field_type, platform)
             VALUES (?, ?, 'author', ?)`,
            [obs.author_id_hash, raw.platform_author_id, raw.platform],
          );
          if (debugEnabled) {
            await store.run(
              `INSERT OR IGNORE INTO debug_identity_map (hash, raw_value, field_type, platform)
               VALUES (?, ?, 'post', ?)`,
              [obs.post_id_hash, raw.platform_post_id, raw.platform],
            );
          }
        }
      } catch (err) {
        console.warn('[Dissipate SW] Identity map storage failed:', err);
      }

      // Persist handle resolver mappings after batch processing
      persistMappings().catch((err) => {
        console.warn('[Dissipate SW] Handle resolver persist failed:', err);
      });

      // Tier 1: store locally in SQLite (direct, no sub-worker)
      try {
        const repos = await getRepos();
        for (const obs of stored) {
          await repos.accountRepo.upsert({
            author_id_hash: obs.author_id_hash,
            platform: obs.platform,
            first_seen_at: obs.observed_at,
            last_seen_at: obs.observed_at,
            obs_count: 0,
            followers: obs.followers ?? null,
            following: obs.following ?? null,
            location: obs.location ?? null,
          });
          await repos.obsRepo.upsert(obs);
        }
      } catch (err) {
        console.warn('[Dissipate SW] Tier 1 storage failed:', err);
      }

      console.log('[DISSIPATE D8] Tier 1 stored', stored.length, 'observations locally');

      // Refresh badge count after new observations are stored
      refreshBadge();

      // Upload to API if tier >= 2 and collector hash is configured
      const tier = await configManager.getTier();
      const collectorHash = await configManager.getCollectorHash();
      const apiBaseUrl = await configManager.getApiBaseUrl();
      console.log('[DISSIPATE D9] Upload | tier:', tier, '| collectorHash:', collectorHash ? 'SET' : 'NULL');
      if (tier >= 2 && collectorHash) {
        uploadToApi(stored, collectorHash, apiBaseUrl, tier as 2 | 3)
          .then(() => {
            chrome.storage.local.set({
              dissipate_last_sync_time: new Date().toISOString(),
              dissipate_pending_sync: 0,
            });
            console.log('[DISSIPATE D9] Tier 2 upload succeeded, sync time recorded');
          })
          .catch((err: unknown) => {
            const errMsg = err instanceof Error ? err.message : String(err);
            chrome.storage.local.get({ dissipate_pending_sync: 0 }, (data) => {
              chrome.storage.local.set({
                dissipate_pending_sync: ((data['dissipate_pending_sync'] as number) ?? 0) + stored.length,
                dissipate_last_upload_error: `${new Date().toISOString()} — ${errMsg}`,
              });
            });
            console.warn('[DISSIPATE D9] Tier 2 upload failed:', err);
          });
      }

      return { handled: true };
    }

    case 'SELECTOR_VALIDATION':
      console.debug('[Dissipate SW] Selector validation:', message.payload);
      return { handled: true };

    case 'LOOKUP_IDENTITY': {
      // Dev-only: resolve a pseudonymized hash back to the raw handle
      const configManager2 = new ConfigManager();
      const isDebug = await configManager2.getDebug();
      if (!isDebug) return { handled: true, data: null };
      const { hash } = message.payload as { hash: string };
      try {
        const store = await getStore();
        const rows = await store.query<{ raw_value: string; field_type: string; platform: string }>(
          'SELECT raw_value, field_type, platform FROM debug_identity_map WHERE hash = ?',
          [hash],
        );
        return { handled: true, data: rows[0] ?? null };
      } catch {
        return { handled: true, data: null };
      }
    }

    case 'BULK_LOOKUP_IDENTITIES': {
      // Dev-only: resolve multiple hashes at once
      const configManager3 = new ConfigManager();
      const isDebug2 = await configManager3.getDebug();
      if (!isDebug2) return { handled: true, data: {} };
      const { hashes } = message.payload as { hashes: string[] };
      try {
        const store = await getStore();
        const result: Record<string, string> = {};
        for (const h of hashes) {
          const rows = await store.query<{ raw_value: string }>(
            'SELECT raw_value FROM debug_identity_map WHERE hash = ?',
            [h],
          );
          if (rows[0]) result[h] = rows[0].raw_value;
        }
        return { handled: true, data: result };
      } catch {
        return { handled: true, data: {} };
      }
    }

    case 'GET_STATS': {
      const configManager = new ConfigManager();
      const tier = await configManager.getTier();
      const collectorHash = await configManager.getCollectorHash();
      const apiBaseUrl = await configManager.getApiBaseUrl();

      let totalObservations = 0;
      let todayObservations = 0;
      let weekObservations = 0;
      let coordinationAlerts = 0;
      let topPlatforms: Array<{ platform: string; count: number }> = [];
      let lastSyncTime: string | null = null;
      let pendingSync = 0;

      try {
        const store = await getStore();

        const totalRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations'
        );
        totalObservations = totalRows[0]?.cnt ?? 0;

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [todayStart.toISOString()]
        );
        todayObservations = todayRows[0]?.cnt ?? 0;

        const weekStart = new Date();
        weekStart.setDate(weekStart.getDate() - 7);
        weekStart.setHours(0, 0, 0, 0);
        const weekRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [weekStart.toISOString()]
        );
        weekObservations = weekRows[0]?.cnt ?? 0;

        const platformRows = await store.query<{ platform: string; cnt: number }>(
          'SELECT platform, COUNT(*) as cnt FROM observations GROUP BY platform ORDER BY cnt DESC LIMIT 5'
        );
        topPlatforms = platformRows.map(r => ({ platform: r.platform, count: r.cnt }));

        // Coordination alerts: same text_hash by different authors within 24h
        const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const alertRows = await store.query<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM (
            SELECT text_hash FROM observations
            WHERE observed_at >= ?
            GROUP BY text_hash
            HAVING COUNT(DISTINCT author_id_hash) > 1
          )`,
          [alertCutoff]
        );
        coordinationAlerts = alertRows[0]?.cnt ?? 0;

      } catch (err) {
        console.warn('[Dissipate SW] GET_STATS SQLite query failed:', err);
      }

      // Fetch backend alerts
      const backendAlerts = await fetchBackendAlertCount();

      // Update extension icon badge with combined count
      updateBadge(coordinationAlerts + backendAlerts);

      // Read last sync time from chrome.storage.local
      try {
        const syncData = await new Promise<Record<string, unknown>>((resolve) => {
          chrome.storage.local.get(
            { dissipate_last_sync_time: null, dissipate_pending_sync: 0 },
            resolve,
          );
        });
        lastSyncTime = (syncData['dissipate_last_sync_time'] as string) ?? null;
        pendingSync = (syncData['dissipate_pending_sync'] as number) ?? 0;
      } catch (err) {
        console.warn('[Dissipate SW] GET_STATS sync data read failed:', err);
      }

      // Debug stats — only computed when debug mode is enabled
      const debugEnabled = await configManager.getDebug();
      let debugStats: DebugStats | null = null;

      if (debugEnabled) {
        try {
          const store = await getStore();
          const hmacKeyBytes = await configManager.getHmacKeyBytes();

          const authorRows = await store.query<{ cnt: number }>(
            'SELECT COUNT(DISTINCT author_id_hash) as cnt FROM observations'
          );
          const uniqueAuthors = authorRows[0]?.cnt ?? 0;

          const dupRows = await store.query<{ cnt: number }>(
            `SELECT SUM(c - 1) as cnt FROM (
              SELECT COUNT(*) as c FROM observations GROUP BY post_id_hash HAVING c > 1
            )`
          );
          const duplicateObservations = dupRows[0]?.cnt ?? 0;

          const dbRows = await store.query<{ obs: number; acc: number }>(
            `SELECT
              (SELECT COUNT(*) FROM observations) as obs,
              (SELECT COUNT(*) FROM accounts) as acc`
          );
          const dbSizeRows = (dbRows[0]?.obs ?? 0) + (dbRows[0]?.acc ?? 0);

          // Estimate storage usage from chrome.storage.local
          let storageBytes = 0;
          try {
            const usage = await new Promise<number>((resolve) => {
              chrome.storage.local.getBytesInUse(null, resolve);
            });
            storageBytes = usage;
          } catch {
            // getBytesInUse may not be available in all contexts
          }

          // Read last upload error
          let lastUploadError: string | null = null;
          try {
            const errData = await new Promise<Record<string, unknown>>((resolve) => {
              chrome.storage.local.get({ dissipate_last_upload_error: null }, resolve);
            });
            lastUploadError = (errData['dissipate_last_upload_error'] as string) ?? null;
          } catch {
            // Non-critical
          }

          debugStats = {
            uniqueAuthors,
            duplicateObservations,
            dbSizeRows,
            hmacKeyPresent: !!hmacKeyBytes,
            collectorHashFull: collectorHash,
            apiBaseUrl,
            lastUploadError,
            storageBytes,
          };
        } catch (err) {
          console.warn('[Dissipate SW] Debug stats query failed:', err);
        }
      }

      const stats: ExtensionStats = {
        totalObservations,
        todayObservations,
        weekObservations,
        topPlatforms,
        coordinationAlerts,
        backendAlerts,
        lastSyncTime,
        pendingSync,
        tier,
        collectorHash,
        apiBaseUrl,
        extensionVersion: EXTENSION_VERSION,
        debug: debugEnabled,
        debugStats,
      };

      return { handled: true, data: stats };
    }

    case 'CLEAR_DATA': {
      try {
        const store = await getStore();
        await store.run('DELETE FROM observations');
        await store.run('DELETE FROM accounts');
        console.log('[Dissipate SW] Local data cleared');
        return { handled: true };
      } catch (err) {
        console.warn('[Dissipate SW] CLEAR_DATA failed:', err);
        return { handled: false, error: String(err) };
      }
    }

    case 'SET_API_BASE_URL': {
      const configManager = new ConfigManager();
      await configManager.setApiBaseUrl(message.payload as string);
      return { handled: true };
    }

    case 'SET_TIER': {
      const configManager = new ConfigManager();
      const newTier = message.payload as 1 | 2 | 3;
      await configManager.setTier(newTier);
      // Notify all dashboard tabs about the tier change
      broadcastToDashboard({ type: 'dissipate:tier-changed', tier: newTier });
      return { handled: true };
    }

    case 'SET_DEBUG': {
      const configManager = new ConfigManager();
      await configManager.setDebug(message.payload as boolean);
      return { handled: true };
    }

    case 'RPC': {
      const { method, params } = (message as any).payload ?? {};
      const result = await handleRpc(method, params ?? {});
      return result.error
        ? { handled: true, data: result.data, error: result.error }
        : { handled: true, data: result.data };
    }

    case 'SHIELD_CHECK_ACCOUNT': {
      const { handle } = message.payload as { handle: string };
      const cacheResult = checkAccount(handle);
      if (cacheResult.flagged) {
        return { handled: true, data: cacheResult };
      }

      // Fallback: check local SQLite data for co-action patterns.
      // This enables the overlay for Tier 1 (local-only) users who have no
      // server-synced cache but do have locally observed co-action signals.
      try {
        const localEntry = await checkAccountLocal(handle);
        if (localEntry) {
          return {
            handled: true,
            data: { flagged: true, entry: localEntry },
          };
        }
      } catch (err) {
        console.warn('[Dissipate SW] Local account check failed:', err);
      }

      return { handled: true, data: cacheResult };
    }

    case 'SHIELD_CHECK_ACCOUNTS_BULK': {
      const { handles } = message.payload as { handles: string[] };
      const result = checkAccountsBulk(handles);
      return { handled: true, data: result };
    }

    case 'SHIELD_GET_STATUS': {
      const wsStatus = getShieldWsStatus();
      const cacheStats = getCacheStats();
      return {
        handled: true,
        data: {
          ws: wsStatus,
          cache: cacheStats,
        },
      };
    }

    case 'SHIELD_FORCE_SYNC': {
      forceCacheSync();
      return { handled: true };
    }

    case 'SHIELD_RECONNECT': {
      reconnectShieldWs();
      return { handled: true };
    }

    case 'SET_JWT_TOKEN': {
      const configManager = new ConfigManager();
      await configManager.setJwtToken(message.payload as string);
      return { handled: true };
    }

    case 'CLEAR_JWT_TOKEN': {
      const configManager = new ConfigManager();
      await configManager.clearJwtToken();
      return { handled: true };
    }

    case 'SHIELD_REPORT_INTERACTION': {
      const report = message.payload as {
        platform: string;
        target_author_id_hash: string;
        target_post_id_hash: string;
        interaction_type: string;
        observed_at: string;
      };

      // Fire-and-forget: upload to API in the background
      (async () => {
        try {
          const configManager = new ConfigManager();
          const jwtToken = await configManager.getJwtToken();
          if (!jwtToken) return;

          const tier = await configManager.getTier();
          if (tier < 2) return;

          const apiBaseUrl = await configManager.getApiBaseUrl();
          const response = await fetch(`${apiBaseUrl}/v1/shield/interactions`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${jwtToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(report),
          });

          if (!response.ok) {
            console.warn('[Shield Interaction] API error:', response.status);
          }
        } catch (err) {
          console.warn('[Shield Interaction] Upload failed:', err);
        }
      })();

      return { handled: true };
    }

    case 'SHIELD_LOOKUP_SCORES': {
      const { authorId } = message.payload as { authorId: string };
      try {
        const store = await getStore();
        const configManager = new ConfigManager();
        const keyBytes = await configManager.getHmacKeyBytes();
        if (!keyBytes) return { handled: true, data: null };
        const hmacKey = await importHmacKey(keyBytes);
        const authorIdHash = await hmacHex(authorId.toLowerCase(), hmacKey);

        const rows = await store.query<{
          automation_score: number | null;
          coordination_score: number | null;
        }>(
          'SELECT automation_score, coordination_score FROM accounts WHERE author_id_hash = ?',
          [authorIdHash],
        );
        return { handled: true, data: rows[0] ?? null };
      } catch (err) {
        console.warn('[Dissipate SW] SHIELD_LOOKUP_SCORES failed:', err);
        return { handled: true, data: null };
      }
    }

    case 'SHIELD_COUNT_IDENTICAL': {
      const { authorId, textHash } = message.payload as { authorId: string; textHash: string };
      try {
        const store = await getStore();
        const configManager = new ConfigManager();
        const keyBytes = await configManager.getHmacKeyBytes();
        if (!keyBytes) return { handled: true, data: 0 };
        const hmacKey = await importHmacKey(keyBytes);
        const authorIdHash = await hmacHex(authorId.toLowerCase(), hmacKey);

        const rows = await store.query<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM observations
           WHERE author_id_hash = ? AND text_hash = ?`,
          [authorIdHash, textHash],
        );
        return { handled: true, data: rows[0]?.cnt ?? 0 };
      } catch (err) {
        console.warn('[Dissipate SW] SHIELD_COUNT_IDENTICAL failed:', err);
        return { handled: true, data: 0 };
      }
    }

    case 'SHIELD_AUDIT_LOG': {
      const { events } = message.payload as {
        events: Array<{
          post_id: string;
          rule_id: string;
          rule_type: string;
          action: string;
          matched_value: string;
        }>;
      };

      // Fire-and-forget: insert into local SQLite
      (async () => {
        try {
          const store = await getStore();
          const configManager = new ConfigManager();
          const keyBytes = await configManager.getHmacKeyBytes();

          // Pseudonymize post_id before storing in audit log
          let localHmacKey: CryptoKey | null = null;
          if (keyBytes) localHmacKey = await importHmacKey(keyBytes);

          const auditEvents: AuditEvent[] = [];
          for (const e of events) {
            const postIdHash = localHmacKey
              ? await hmacHex(e.post_id.toLowerCase(), localHmacKey)
              : e.post_id;

            auditEvents.push({
              post_id_hash: postIdHash,
              rule_id: e.rule_id,
              rule_type: e.rule_type,
              action: e.action,
              matched_value: e.matched_value,
              created_at: new Date().toISOString(),
            });
          }

          await insertAuditEvents(store, auditEvents);
        } catch (err) {
          console.warn('[Dissipate SW] SHIELD_AUDIT_LOG insert failed:', err);
        }
      })();

      return { handled: true };
    }

    case 'SHIELD_AUDIT_STATS': {
      try {
        const store = await getStore();
        const stats = await getAuditStats(store);
        return { handled: true, data: stats };
      } catch (err) {
        console.warn('[Dissipate SW] SHIELD_AUDIT_STATS failed:', err);
        return { handled: true, data: null };
      }
    }

    case 'SHIELD_SYNC_SCORES': {
      forceScoreSync();
      return { handled: true };
    }

    default:
      return { handled: false, error: `Unknown message type: ${message.type}` };
  }
}

// ── RPC handler for Shield dashboard ──────────────────────────────────────
async function handleRpc(
  method: string,
  params: Record<string, unknown> = {},
): Promise<{ data: unknown; error?: string }> {
  try {
    const store = await getStore();
    const configManager = new ConfigManager();

    switch (method) {
      case 'ping': {
        const tier = await configManager.getTier();
        const wsStatus = getShieldWsStatus();
        const cacheStats = getCacheStats();
        const resolverStats = getResolverStats();
        return {
          data: {
            version: EXTENSION_VERSION,
            tier,
            capabilities: ['rpc', 'observations', 'stats', 'settings', 'shield'],
            shield: { ws: wsStatus, cache: cacheStats, resolver: resolverStats },
          },
        };
      }

      case 'getStats': {
        const tier = await configManager.getTier();
        const collectorHash = await configManager.getCollectorHash();
        const apiBaseUrl = await configManager.getApiBaseUrl();

        const totalRows = await store.query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM observations');
        const total = totalRows[0]?.cnt ?? 0;

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [todayStart.toISOString()],
        );
        const today = todayRows[0]?.cnt ?? 0;

        const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const weekRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [weekStart.toISOString()],
        );
        const week = weekRows[0]?.cnt ?? 0;

        const platformRows = await store.query<{ platform: string; cnt: number }>(
          'SELECT platform, COUNT(*) as cnt FROM observations GROUP BY platform ORDER BY cnt DESC LIMIT 5',
        );
        const platforms = platformRows.map(r => ({ platform: r.platform, count: r.cnt }));

        const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const alertRows = await store.query<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM (
            SELECT text_hash FROM observations WHERE observed_at >= ?
            GROUP BY text_hash HAVING COUNT(DISTINCT author_id_hash) > 1
          )`,
          [alertCutoff],
        );
        const alerts = alertRows[0]?.cnt ?? 0;

        return {
          data: { total, today, week, platforms, alerts, tier, version: EXTENSION_VERSION, collectorHash, apiBaseUrl },
        };
      }

      case 'getObservations': {
        const limit = (params.limit as number) ?? 50;
        const offset = (params.offset as number) ?? 0;
        const items = await store.query(
          'SELECT * FROM observations ORDER BY observed_at DESC LIMIT ? OFFSET ?',
          [limit, offset],
        );
        const totalRows = await store.query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM observations');
        return { data: { items, total: totalRows[0]?.cnt ?? 0 } };
      }

      case 'getAccounts': {
        const limit = (params.limit as number) ?? 20;
        const items = await store.query(
          'SELECT * FROM accounts ORDER BY obs_count DESC LIMIT ?',
          [limit],
        );
        const totalRows = await store.query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM accounts');
        return { data: { items, total: totalRows[0]?.cnt ?? 0 } };
      }

      case 'getCoActionAlerts': {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const items = await store.query(
          `SELECT text_hash, COUNT(DISTINCT author_id_hash) as author_count, MAX(observed_at) as latest
           FROM observations WHERE observed_at >= ?
           GROUP BY text_hash HAVING COUNT(DISTINCT author_id_hash) >= 3
           ORDER BY latest DESC LIMIT 20`,
          [since],
        );
        return { data: { items } };
      }

      case 'getNarratives': {
        const rows = await store.query<{ hashtags_json: string }>(
          "SELECT hashtags_json FROM observations WHERE hashtags_json IS NOT NULL AND hashtags_json != '[]'",
        );
        const counts: Record<string, number> = {};
        for (const row of rows) {
          try {
            const tags = JSON.parse(row.hashtags_json);
            for (const tag of tags) {
              counts[tag] = (counts[tag] ?? 0) + 1;
            }
          } catch { /* skip */ }
        }
        const items = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20)
          .map(([category, count]) => ({ category: `#${category}`, count }));
        return { data: { items } };
      }

      case 'getSourceBreakdown': {
        const items = await store.query<{ source: string; count: number }>(
          `SELECT source_app as source, COUNT(*) as count FROM observations
           WHERE source_app IS NOT NULL GROUP BY source_app ORDER BY count DESC`,
        );
        return { data: { items } };
      }

      case 'lookupAuthor': {
        const authorHash = params.author_id_hash as string;
        if (!authorHash) return { data: null, error: 'author_id_hash is required' };
        const authorRows = await store.query<{
          author_id_hash: string;
          platform: string;
          first_seen_at: string;
          last_seen_at: string;
          obs_count: number;
          followers: number | null;
          following: number | null;
          location: string | null;
        }>(
          'SELECT * FROM accounts WHERE author_id_hash = ? LIMIT 1',
          [authorHash],
        );
        return { data: authorRows[0] ?? null };
      }

      case 'getSettings': {
        const tier = await configManager.getTier();
        const overlayEnabled = await configManager.getOverlayEnabled();
        const overlayMinSeverity = await configManager.getOverlayMinSeverity();
        const filtersRaw = await new Promise<Record<string, unknown>>((resolve) => {
          chrome.storage.local.get({ dissipate_filter_rules: [], dissipate_notification_settings: {} }, resolve);
        });
        return {
          data: {
            tier,
            filters: filtersRaw['dissipate_filter_rules'] ?? [],
            notifications: filtersRaw['dissipate_notification_settings'] ?? {},
            overlayEnabled,
            overlayMinSeverity,
          },
        };
      }

      case 'updateSettings': {
        const updates: Record<string, unknown> = {};
        if (params.filters !== undefined) updates['dissipate_filter_rules'] = params.filters;
        if (params.notifications !== undefined) updates['dissipate_notification_settings'] = params.notifications;
        if (params.overlayEnabled !== undefined) {
          await configManager.setOverlayEnabled(params.overlayEnabled as boolean);
        }
        if (params.overlayMinSeverity !== undefined) {
          await configManager.setOverlayMinSeverity(params.overlayMinSeverity as string);
        }
        if (Object.keys(updates).length > 0) {
          await new Promise<void>((resolve) => chrome.storage.local.set(updates, resolve));
        }
        return { data: { ok: true } };
      }

      case 'getAuditStats': {
        const auditStats = await getAuditStats(store);
        return { data: auditStats };
      }

      default:
        return { data: null, error: `Unknown RPC method: ${method}` };
    }
  } catch (err) {
    return { data: null, error: String(err) };
  }
}
