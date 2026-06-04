# Extension Shield Integration — WebSocket Alerts, In-Page Overlays, Interaction Reporting

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the browser extension into the Shield alert pipeline with three capabilities: (1) real-time OS notifications via WebSocket, (2) in-page visual overlays on X for flagged accounts, and (3) interaction reporting that feeds the user_graph.

**Scope:** Extension-only changes. No push delivery service, no Shield worker, no graph sync. Assumes Plans 1-3 (Shield worker, push service, graph sync) are implemented and the API endpoints they define exist.

**Tech Stack:** TypeScript, Chrome MV3 APIs (notifications, storage, runtime messaging, alarms), WebSocket (native browser API).

**Spec:** `docs/superpowers/specs/2026-05-20-shield-push-notifications-design.md`

**Depends on:** Shield worker producing messages on `q.push.deliver`, push notification service relaying to WebSocket gateway, API serving `GET /v1/shield/flagged-accounts` and `POST /v1/shield/interactions`.

---

## File Map

### New files

| File                                                    | Purpose                                                                                                           |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `extension/src/background/shield-ws.ts`                 | WebSocket client — connects to gateway, handles `shield_alert` messages, creates chrome.notifications             |
| `extension/src/background/shield-cache.ts`              | Flagged accounts cache — periodic sync from API, chrome.storage.local, message handler for content script queries |
| `extension/src/content-scripts/shield-overlay.ts`       | In-page overlay system — DOM mutation watching, avatar rings, profile banners, tooltips                           |
| `extension/src/content-scripts/interaction-reporter.ts` | Detects user interactions (like, reply, retweet) and reports to API                                               |
| `extension/src/shared/types/shield.types.ts`            | Type definitions for Shield alert messages, flagged account entries, interaction reports                          |

### Modified files

| File                                         | Change                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `extension/manifest.json`                    | Add `notifications` permission, update CSP for WebSocket                                   |
| `extension/src/background/service-worker.ts` | Import and initialize shield-ws, shield-cache; add message routing for `SHIELD_*` messages |
| `extension/src/background/config.manager.ts` | Add JWT token storage (get/set/clear), WebSocket gateway URL config                        |
| `extension/src/content-scripts/bootstrap.ts` | Import and initialize shield-overlay and interaction-reporter modules                      |

---

## Task 1: Shield Type Definitions

**Files:**

- New: `extension/src/shared/types/shield.types.ts`

- [ ] **Step 1: Create shield.types.ts**

```typescript
// extension/src/shared/types/shield.types.ts

/** Severity levels — determines notification behavior and visual treatment. */
export type ShieldSeverity = 'critical' | 'high' | 'medium' | 'low';

/** Alert type enums matching the Shield worker output. */
export type ShieldAlertType =
  | 'shield_bot_follower'
  | 'shield_campaign_exposure'
  | 'shield_suspicious_interaction'
  | 'shield_new_threat_follower'
  | 'shield_graph_scan_complete';

/**
 * Shield alert message received via WebSocket from the push notification service.
 * Schema matches the Shield worker output message defined in the spec.
 */
export interface ShieldAlertMessage {
  user_id: string;
  alert_type: ShieldAlertType;
  severity: ShieldSeverity;
  title: string;
  body: string;
  entity_id: string;
  entity_type: 'account' | 'campaign';
  action_url: string;
  channels: Array<'web_push' | 'extension'>;
  metadata: {
    scores: {
      automation: number;
      coordination: number;
    };
    relationship: string;
    campaign_id: string | null;
  };
  created_at: string;
}

/**
 * Flagged account entry returned by GET /v1/shield/flagged-accounts.
 * The API returns HMAC-hashed author IDs so the extension can match
 * against its own HMAC'd observation data.
 */
export interface FlaggedAccount {
  author_id_hash: string;
  severity: ShieldSeverity;
  automation_score: number;
  coordination_score: number;
  campaign_ids: string[];
  flagged_at: string;
  reason_summary: string;
}

/**
 * Compact cache entry stored in chrome.storage.local.
 * Stripped down from FlaggedAccount for fast lookup.
 */
export interface FlaggedAccountCacheEntry {
  s: ShieldSeverity; // severity
  a: number; // automation_score
  c: number; // coordination_score
  r: string; // reason_summary
  cam: string[]; // campaign_ids
}

/**
 * The full cache structure stored under `dissipate_flagged_accounts`.
 * Keys are HMAC-hashed author IDs.
 */
export type FlaggedAccountCache = Record<string, FlaggedAccountCacheEntry>;

/**
 * Interaction report sent to POST /v1/shield/interactions.
 */
export interface InteractionReport {
  platform: 'x_twitter';
  target_author_id_hash: string;
  target_post_id_hash: string;
  interaction_type: 'reply' | 'like' | 'retweet' | 'quote';
  observed_at: string;
}

/**
 * WebSocket message envelope. The gateway sends JSON messages
 * with a `type` discriminator.
 */
export interface WsMessage {
  type: 'shield_alert' | 'ping' | 'auth_success' | 'auth_error';
  payload?: ShieldAlertMessage;
}

/**
 * Message types for communication between content script and service worker.
 */
export interface ShieldCacheQuery {
  type: 'SHIELD_CHECK_ACCOUNT';
  payload: { author_id_hash: string };
}

export interface ShieldCacheResponse {
  flagged: boolean;
  entry: FlaggedAccountCacheEntry | null;
}

export interface ShieldCacheBulkQuery {
  type: 'SHIELD_CHECK_ACCOUNTS_BULK';
  payload: { author_id_hashes: string[] };
}

export interface ShieldCacheBulkResponse {
  results: Record<string, FlaggedAccountCacheEntry>;
}
```

- [ ] **Step 2: Commit**

```bash
git add extension/src/shared/types/shield.types.ts
git commit -m "feat(extension): add Shield type definitions for alerts, cache, and interactions"
```

---

## Task 2: ConfigManager Extensions

**Files:**

- Modify: `extension/src/background/config.manager.ts`

- [ ] **Step 1: Add JWT and WebSocket gateway URL storage**

Add the following constants after the existing `KEY_DEBUG` constant:

```typescript
const KEY_JWT_TOKEN = 'dissipate_jwt_token';
const KEY_WS_GATEWAY_URL = 'dissipate_ws_gateway_url';
const KEY_SHIELD_ENABLED = 'dissipate_shield_enabled';

const DEFAULT_WS_GATEWAY_URL = 'ws://localhost:3001';
```

Add the following methods to the `ConfigManager` class after the existing `setDebug` method:

```typescript
  async getJwtToken(): Promise<string | null> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_JWT_TOKEN], (result) => {
        const stored = result[KEY_JWT_TOKEN];
        resolve(typeof stored === 'string' ? stored : null);
      });
    });
  }

  async setJwtToken(token: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_JWT_TOKEN]: token }, resolve);
    });
  }

  async clearJwtToken(): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.remove(KEY_JWT_TOKEN, resolve);
    });
  }

  async getWsGatewayUrl(): Promise<string> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_WS_GATEWAY_URL], (result) => {
        const stored = result[KEY_WS_GATEWAY_URL];
        resolve(typeof stored === 'string' ? stored : DEFAULT_WS_GATEWAY_URL);
      });
    });
  }

  async setWsGatewayUrl(url: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_WS_GATEWAY_URL]: url }, resolve);
    });
  }

  async getShieldEnabled(): Promise<boolean> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_SHIELD_ENABLED], (result) => {
        // Shield is enabled by default for tier 2+
        resolve(result[KEY_SHIELD_ENABLED] !== false);
      });
    });
  }

  async setShieldEnabled(enabled: boolean): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_SHIELD_ENABLED]: enabled }, resolve);
    });
  }
```

- [ ] **Step 2: Commit**

```bash
git add extension/src/background/config.manager.ts
git commit -m "feat(extension): add JWT, WebSocket gateway, and Shield toggle to ConfigManager"
```

---

## Task 3: Manifest Changes

**Files:**

- Modify: `extension/manifest.json`

- [ ] **Step 1: Add notifications permission**

Add `"notifications"` to the `permissions` array. The current permissions are:

```json
"permissions": ["storage", "alarms", "scripting"]
```

Change to:

```json
"permissions": ["storage", "alarms", "scripting", "notifications"]
```

- [ ] **Step 2: Update CSP for WebSocket connections**

The Content Security Policy needs to allow `connect-src` for the WebSocket gateway. Update the `content_security_policy` block from:

```json
"content_security_policy": {
  "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"
}
```

To:

```json
"content_security_policy": {
  "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; connect-src 'self' ws://localhost:* wss://*.dissipate.io"
}
```

Note: The service worker runs as an extension page, so the `extension_pages` CSP governs its network access. `ws://localhost:*` covers dev; `wss://*.dissipate.io` covers production. Content scripts inherit the host page's CSP for their own fetches, but `chrome.runtime.sendMessage` to the service worker is not subject to CSP.

- [ ] **Step 3: Commit**

```bash
git add extension/manifest.json
git commit -m "feat(extension): add notifications permission and WebSocket CSP to manifest"
```

---

## Task 4: WebSocket Client (Service Worker)

**Files:**

- New: `extension/src/background/shield-ws.ts`

This module manages a persistent WebSocket connection from the service worker to the Shield notification gateway. It handles authentication, reconnection with exponential backoff, keep-alive pings, and dispatches incoming `shield_alert` messages as chrome.notifications.

- [ ] **Step 1: Create shield-ws.ts**

```typescript
// extension/src/background/shield-ws.ts
/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import type { WsMessage, ShieldAlertMessage, ShieldSeverity } from '../shared/types/shield.types';

const LOG_PREFIX = '[Shield WS]';
const RECONNECT_BASE_MS = 2_000;
const RECONNECT_MAX_MS = 60_000;
const PING_INTERVAL_MS = 25_000; // Keep-alive inside MV3's 30s idle window
const NOTIFICATION_ICON = 'icons/icon-128.png';

// Notification ID prefix — used to track which notification maps to which alert
const NOTIF_PREFIX = 'shield_';

let ws: WebSocket | null = null;
let reconnectAttempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let isConnecting = false;
let isShutdown = false;

/**
 * Compute reconnect delay with exponential backoff + jitter.
 * 2s, 4s, 8s, 16s, 32s, capped at 60s.
 */
function reconnectDelay(): number {
  const base = Math.min(RECONNECT_BASE_MS * Math.pow(2, reconnectAttempts), RECONNECT_MAX_MS);
  // Add 0-25% jitter to prevent thundering herd
  const jitter = base * 0.25 * Math.random();
  return base + jitter;
}

/**
 * Determine whether a given severity should produce an OS notification.
 * Per the delivery matrix in the spec:
 * - Critical/High: immediate notification
 * - Medium: silent (no OS notification, overlay only)
 * - Low: none
 */
function shouldNotify(severity: ShieldSeverity): boolean {
  return severity === 'critical' || severity === 'high';
}

/**
 * Determine whether the notification should play a sound.
 * Only critical alerts get sound.
 */
function shouldPlaySound(severity: ShieldSeverity): boolean {
  return severity === 'critical';
}

/**
 * Create a chrome.notification from a Shield alert message.
 */
function showNotification(alert: ShieldAlertMessage): void {
  if (!shouldNotify(alert.severity)) return;

  const notifId = `${NOTIF_PREFIX}${alert.entity_id}_${Date.now()}`;

  chrome.notifications.create(notifId, {
    type: 'basic',
    iconUrl: NOTIFICATION_ICON,
    title: alert.title,
    message: alert.body,
    priority: alert.severity === 'critical' ? 2 : 1,
    silent: !shouldPlaySound(alert.severity),
    requireInteraction: alert.severity === 'critical',
  });

  // Store the action_url so we can open it when the notification is clicked.
  // Use chrome.storage.session if available (MV3), otherwise local.
  const actionUrlKey = `notif_action_${notifId}`;
  chrome.storage.local.set({ [actionUrlKey]: alert.action_url });

  // Clean up the stored action URL after 5 minutes (notification likely expired)
  setTimeout(
    () => {
      chrome.storage.local.remove(actionUrlKey);
    },
    5 * 60 * 1000
  );
}

/**
 * Handle notification click — open dashboard to the alert's action_url.
 */
function handleNotificationClick(notifId: string): void {
  if (!notifId.startsWith(NOTIF_PREFIX)) return;

  const actionUrlKey = `notif_action_${notifId}`;
  chrome.storage.local.get(actionUrlKey, async (data) => {
    const actionPath = data[actionUrlKey] as string | undefined;
    chrome.notifications.clear(notifId);
    chrome.storage.local.remove(actionUrlKey);

    const configManager = new ConfigManager();
    const apiBaseUrl = await configManager.getApiBaseUrl();
    // Dashboard URL is the API base URL's origin (same host, different path)
    // In production this will be the dashboard domain; for dev it's localhost:3000
    const dashboardOrigin = new URL(apiBaseUrl).origin;
    const targetUrl = actionPath ? `${dashboardOrigin}${actionPath}` : dashboardOrigin;

    // Try to find an existing dashboard tab and update it
    chrome.tabs.query({ url: `${dashboardOrigin}/*` }, (tabs) => {
      if (tabs.length > 0 && tabs[0]!.id !== undefined) {
        chrome.tabs.update(tabs[0]!.id, { url: targetUrl, active: true });
        if (tabs[0]!.windowId !== undefined) {
          chrome.windows.update(tabs[0]!.windowId, { focused: true });
        }
      } else {
        chrome.tabs.create({ url: targetUrl });
      }
    });
  });
}

/**
 * Process an incoming WebSocket message.
 */
function handleMessage(raw: string): void {
  let msg: WsMessage;
  try {
    msg = JSON.parse(raw) as WsMessage;
  } catch {
    console.warn(LOG_PREFIX, 'Failed to parse WebSocket message:', raw.slice(0, 200));
    return;
  }

  switch (msg.type) {
    case 'auth_success':
      console.log(LOG_PREFIX, 'Authenticated with gateway');
      reconnectAttempts = 0;
      break;

    case 'auth_error':
      console.error(LOG_PREFIX, 'Authentication rejected by gateway');
      // Don't reconnect on auth error — token is invalid.
      // User needs to re-authenticate via X SSO.
      shutdown();
      break;

    case 'ping':
      // Gateway ping — respond with pong
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
      break;

    case 'shield_alert':
      if (msg.payload) {
        console.log(LOG_PREFIX, 'Received alert:', msg.payload.alert_type, msg.payload.severity);
        showNotification(msg.payload);

        // Broadcast to any open dashboard tabs via storage
        chrome.storage.local.set({
          dissipate_broadcast: {
            type: 'dissipate:shield-alert',
            alert: msg.payload,
            ts: Date.now(),
          },
        });
      }
      break;

    default:
      console.debug(LOG_PREFIX, 'Unknown message type:', (msg as Record<string, unknown>).type);
  }
}

/**
 * Start the keep-alive ping interval.
 * MV3 service workers terminate after ~30s of inactivity.
 * The WebSocket itself keeps the worker alive while connected,
 * but we send periodic pings to ensure the connection stays healthy
 * and to detect stale connections early.
 */
function startPingInterval(): void {
  stopPingInterval();
  pingTimer = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ping' }));
    }
  }, PING_INTERVAL_MS);
}

function stopPingInterval(): void {
  if (pingTimer !== null) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}

/**
 * Schedule a reconnection attempt with exponential backoff.
 */
function scheduleReconnect(): void {
  if (isShutdown) return;
  if (reconnectTimer !== null) return;

  const delay = reconnectDelay();
  reconnectAttempts++;
  console.log(
    LOG_PREFIX,
    `Reconnecting in ${Math.round(delay / 1000)}s (attempt ${reconnectAttempts})`
  );

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

/**
 * Establish a WebSocket connection to the Shield notification gateway.
 * Called on extension startup and after disconnections.
 */
async function connect(): Promise<void> {
  if (isConnecting || isShutdown) return;
  if (ws?.readyState === WebSocket.OPEN || ws?.readyState === WebSocket.CONNECTING) return;

  const configManager = new ConfigManager();
  const jwtToken = await configManager.getJwtToken();
  if (!jwtToken) {
    console.log(
      LOG_PREFIX,
      'No JWT token — skipping WebSocket connection (user not authenticated)'
    );
    return;
  }

  const shieldEnabled = await configManager.getShieldEnabled();
  if (!shieldEnabled) {
    console.log(LOG_PREFIX, 'Shield disabled — skipping WebSocket connection');
    return;
  }

  const tier = await configManager.getTier();
  if (tier < 2) {
    console.log(LOG_PREFIX, 'Tier', tier, '— Shield requires tier 2+, skipping');
    return;
  }

  const gatewayUrl = await configManager.getWsGatewayUrl();
  isConnecting = true;

  try {
    console.log(LOG_PREFIX, 'Connecting to', gatewayUrl);
    ws = new WebSocket(gatewayUrl);

    ws.onopen = () => {
      isConnecting = false;
      console.log(LOG_PREFIX, 'Connected — sending auth');
      // Authenticate immediately after connection
      ws!.send(
        JSON.stringify({
          type: 'auth',
          token: jwtToken,
        })
      );
      startPingInterval();
    };

    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        handleMessage(event.data);
      }
    };

    ws.onclose = (event) => {
      isConnecting = false;
      stopPingInterval();
      ws = null;
      console.log(LOG_PREFIX, 'Disconnected:', event.code, event.reason);
      // 4001 = auth rejected, don't reconnect
      if (event.code !== 4001) {
        scheduleReconnect();
      }
    };

    ws.onerror = (event) => {
      isConnecting = false;
      console.error(LOG_PREFIX, 'WebSocket error:', event);
      // onclose will fire after onerror, triggering reconnect
    };
  } catch (err) {
    isConnecting = false;
    console.error(LOG_PREFIX, 'Failed to create WebSocket:', err);
    scheduleReconnect();
  }
}

/**
 * Gracefully close the WebSocket connection and stop reconnection.
 */
function shutdown(): void {
  isShutdown = true;
  stopPingInterval();
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (ws) {
    ws.close(1000, 'extension shutdown');
    ws = null;
  }
}

/**
 * Re-initialize the connection (e.g., after login or config change).
 * Resets the shutdown flag and reconnect counter.
 */
export function reconnectShieldWs(): void {
  shutdown();
  isShutdown = false;
  reconnectAttempts = 0;
  connect();
}

/**
 * Get the current connection status for UI display.
 */
export function getShieldWsStatus(): 'connected' | 'connecting' | 'disconnected' | 'disabled' {
  if (isShutdown) return 'disabled';
  if (ws?.readyState === WebSocket.OPEN) return 'connected';
  if (ws?.readyState === WebSocket.CONNECTING || isConnecting) return 'connecting';
  return 'disconnected';
}

/**
 * Initialize the Shield WebSocket system.
 * Call once from the service worker's top-level scope.
 * Sets up the notification click handler and begins connection.
 */
export function initShieldWs(): void {
  // Handle notification clicks
  chrome.notifications.onClicked.addListener(handleNotificationClick);

  // React to config changes — reconnect when JWT or shield settings change
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;

    if (changes['dissipate_jwt_token']) {
      if (changes['dissipate_jwt_token'].newValue) {
        reconnectShieldWs();
      } else {
        // JWT cleared (logout) — disconnect
        shutdown();
        isShutdown = false; // Allow future reconnection after re-login
      }
    }

    if (changes['dissipate_shield_enabled']) {
      if (changes['dissipate_shield_enabled'].newValue === false) {
        shutdown();
        isShutdown = false;
      } else {
        reconnectShieldWs();
      }
    }

    if (changes['dissipate_tier']) {
      const newTier = changes['dissipate_tier'].newValue as number;
      if (newTier >= 2) {
        reconnectShieldWs();
      } else {
        shutdown();
        isShutdown = false;
      }
    }
  });

  // Attempt initial connection
  connect();
}
```

- [ ] **Step 2: Verify shield-ws compiles in isolation**

```bash
cd extension && npx tsc --noEmit src/background/shield-ws.ts
```

- [ ] **Step 3: Commit**

```bash
git add extension/src/background/shield-ws.ts
git commit -m "feat(extension): add Shield WebSocket client with auth, reconnection, and chrome.notifications"
```

---

## Task 5: Flagged Accounts Cache

**Files:**

- New: `extension/src/background/shield-cache.ts`

This module manages a local cache of flagged account IDs synced from the API every 5 minutes. Content scripts query the cache via `chrome.runtime.sendMessage` to determine whether accounts visible in the feed are flagged.

- [ ] **Step 1: Create shield-cache.ts**

```typescript
// extension/src/background/shield-cache.ts
/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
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

/**
 * Load the cache from chrome.storage.local into memory.
 */
async function loadCacheFromStorage(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([CACHE_STORAGE_KEY], (result) => {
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
    chrome.storage.local.set(
      {
        [CACHE_STORAGE_KEY]: memoryCache,
        [CACHE_LAST_SYNC_KEY]: new Date().toISOString(),
      },
      resolve
    );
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
 * The API returns HMAC-hashed author IDs that match the extension's
 * own pseudonymized data.
 */
async function syncFromApi(): Promise<void> {
  const configManager = new ConfigManager();
  const jwtToken = await configManager.getJwtToken();
  if (!jwtToken) {
    console.log(LOG_PREFIX, 'No JWT — skipping cache sync');
    return;
  }

  const tier = await configManager.getTier();
  if (tier < 2) {
    console.log(LOG_PREFIX, 'Tier', tier, '— skipping cache sync');
    return;
  }

  const shieldEnabled = await configManager.getShieldEnabled();
  if (!shieldEnabled) {
    console.log(LOG_PREFIX, 'Shield disabled — skipping cache sync');
    return;
  }

  const apiBaseUrl = await configManager.getApiBaseUrl();
  const url = `${apiBaseUrl}/v1/shield/flagged-accounts`;

  try {
    console.log(LOG_PREFIX, 'Syncing flagged accounts from', url);
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.status === 401) {
      console.warn(LOG_PREFIX, 'JWT expired or invalid — clearing token');
      await configManager.clearJwtToken();
      return;
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      console.error(LOG_PREFIX, 'API error:', response.status, text.slice(0, 200));
      return;
    }

    const data = (await response.json()) as { accounts: FlaggedAccount[] };
    const accounts = data.accounts ?? [];

    // Rebuild the cache from scratch (full replace, not merge)
    const newCache: FlaggedAccountCache = {};
    for (const account of accounts) {
      newCache[account.author_id_hash] = toCompactEntry(account);
    }

    memoryCache = newCache;
    await saveCacheToStorage();

    console.log(LOG_PREFIX, 'Cache synced:', Object.keys(memoryCache).length, 'flagged accounts');
  } catch (err) {
    console.error(LOG_PREFIX, 'Sync failed:', err);
  }
}

/**
 * Look up a single author_id_hash in the cache.
 */
export function checkAccount(authorIdHash: string): ShieldCacheResponse {
  const entry = memoryCache[authorIdHash] ?? null;
  return {
    flagged: entry !== null,
    entry,
  };
}

/**
 * Look up multiple author_id_hashes in the cache (batch query).
 */
export function checkAccountsBulk(authorIdHashes: string[]): ShieldCacheBulkResponse {
  const results: Record<string, FlaggedAccountCacheEntry> = {};
  for (const hash of authorIdHashes) {
    const entry = memoryCache[hash];
    if (entry) {
      results[hash] = entry;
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
export function initShieldCache(): void {
  // Load existing cache from storage
  loadCacheFromStorage().then(() => {
    console.log(LOG_PREFIX, 'Loaded', Object.keys(memoryCache).length, 'cached flagged accounts');
  });

  // Set up periodic sync via chrome.alarms (survives service worker restarts)
  chrome.alarms.create(SYNC_ALARM_NAME, {
    delayInMinutes: 0.1, // First sync ~6 seconds after startup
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
```

- [ ] **Step 2: Commit**

```bash
git add extension/src/background/shield-cache.ts
git commit -m "feat(extension): add Shield flagged accounts cache with periodic API sync"
```

---

## Task 6: Service Worker Integration

**Files:**

- Modify: `extension/src/background/service-worker.ts`

Wire shield-ws and shield-cache into the service worker. Add message routing for Shield-related messages from content scripts.

- [ ] **Step 1: Add imports at the top of service-worker.ts**

After the existing imports (after the `LocalAccountRepo` import line), add:

```typescript
import { initShieldWs, getShieldWsStatus, reconnectShieldWs } from './shield-ws';
import {
  initShieldCache,
  checkAccount,
  checkAccountsBulk,
  getCacheStats,
  forceCacheSync,
} from './shield-cache';
```

- [ ] **Step 2: Initialize Shield systems on startup**

After the existing `ensureHmacKey().catch(console.error);` and `ensureInterceptorRegistered().catch(console.error);` lines that run on every SW startup, add:

```typescript
// Initialize Shield subsystems (WebSocket + cache)
initShieldWs();
initShieldCache();
```

- [ ] **Step 3: Add Shield message routing to the routeMessage function**

In the `routeMessage` function's `switch (message.type)` block, before the `default:` case, add these new cases:

```typescript
    case 'SHIELD_CHECK_ACCOUNT': {
      const { author_id_hash } = message.payload as { author_id_hash: string };
      const result = checkAccount(author_id_hash);
      return { handled: true, data: result };
    }

    case 'SHIELD_CHECK_ACCOUNTS_BULK': {
      const { author_id_hashes } = message.payload as { author_id_hashes: string[] };
      const result = checkAccountsBulk(author_id_hashes);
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
```

- [ ] **Step 4: Add Shield status to the RPC `ping` handler**

In the `handleRpc` function's `case 'ping':` block, update the return statement to include Shield status. Change:

```typescript
return {
  data: {
    version: EXTENSION_VERSION,
    tier,
    capabilities: ['rpc', 'observations', 'stats', 'settings'],
  },
};
```

To:

```typescript
const wsStatus = getShieldWsStatus();
const cacheStats = getCacheStats();
return {
  data: {
    version: EXTENSION_VERSION,
    tier,
    capabilities: ['rpc', 'observations', 'stats', 'settings', 'shield'],
    shield: { ws: wsStatus, cache: cacheStats },
  },
};
```

- [ ] **Step 5: Commit**

```bash
git add extension/src/background/service-worker.ts
git commit -m "feat(extension): integrate Shield WS and cache into service worker message routing"
```

---

## Task 7: In-Page Overlay — Shield Overlay Content Script

**Files:**

- New: `extension/src/content-scripts/shield-overlay.ts`

This module runs in the ISOLATED content script world on X pages. It watches DOM mutations for account elements (avatars, profile headers) and injects visual indicators for flagged accounts. It communicates with the service worker via `chrome.runtime.sendMessage` to check the flagged accounts cache.

- [ ] **Step 1: Create shield-overlay.ts**

```typescript
// extension/src/content-scripts/shield-overlay.ts
/// <reference types="chrome"/>

import type {
  FlaggedAccountCacheEntry,
  ShieldCacheResponse,
  ShieldCacheBulkResponse,
  ShieldSeverity,
} from '../shared/types/shield.types';
import { importHmacKey, hmacHex } from '../shared/crypto/hmac';
import { ConfigManager } from '../background/config.manager';

const LOG_PREFIX = '[Shield Overlay]';
const SHIELD_ATTR = 'data-dissipate-shield';
const SHIELD_TOOLTIP_CLASS = '__dissipate_shield_tooltip';
const SHIELD_BANNER_ID = '__dissipate_shield_banner';
const SHIELD_BADGE_CLASS = '__dissipate_shield_badge';

// Debounce timer for batch lookups from DOM mutations
let pendingLookupTimer: ReturnType<typeof setTimeout> | null = null;
const pendingHandles = new Set<string>();

// Cache of already-checked handles to avoid repeated message passing.
// Maps raw handle -> { flagged, entry } or null (checked but not flagged).
const localCheckCache = new Map<string, FlaggedAccountCacheEntry | null>();
const LOCAL_CHECK_CACHE_MAX = 500;

// HMAC key loaded once — needed to hash raw handles before sending to SW
let hmacKey: CryptoKey | null = null;
let hmacKeyPromise: Promise<CryptoKey | null> | null = null;

async function getHmacKey(): Promise<CryptoKey | null> {
  if (hmacKey) return hmacKey;
  if (hmacKeyPromise) return hmacKeyPromise;

  hmacKeyPromise = (async () => {
    try {
      const configManager = new ConfigManager();
      const keyBytes = await configManager.getHmacKeyBytes();
      if (!keyBytes) return null;
      hmacKey = await importHmacKey(keyBytes);
      return hmacKey;
    } catch (err) {
      console.error(LOG_PREFIX, 'Failed to load HMAC key:', err);
      return null;
    }
  })();

  return hmacKeyPromise;
}

/**
 * Send a message to the service worker and get the response.
 */
function sendToSW<T>(type: string, payload: unknown): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve((response?.data ?? response) as T);
      });
    } catch {
      resolve(null);
    }
  });
}

/**
 * Check a single handle against the flagged accounts cache.
 * Hashes the handle with HMAC before querying.
 */
async function checkHandle(rawHandle: string): Promise<FlaggedAccountCacheEntry | null> {
  // Check local cache first
  if (localCheckCache.has(rawHandle)) {
    return localCheckCache.get(rawHandle) ?? null;
  }

  const key = await getHmacKey();
  if (!key) return null;

  const hash = await hmacHex(rawHandle.toLowerCase(), key);
  const result = await sendToSW<ShieldCacheResponse>('SHIELD_CHECK_ACCOUNT', {
    author_id_hash: hash,
  });

  const entry = result?.flagged ? result.entry : null;

  // Store in local cache
  localCheckCache.set(rawHandle, entry);
  if (localCheckCache.size > LOCAL_CHECK_CACHE_MAX) {
    const firstKey = localCheckCache.keys().next().value;
    if (firstKey !== undefined) localCheckCache.delete(firstKey);
  }

  return entry;
}

/**
 * Check multiple handles in bulk. More efficient than individual checks.
 */
async function checkHandlesBulk(
  rawHandles: string[]
): Promise<Map<string, FlaggedAccountCacheEntry>> {
  const key = await getHmacKey();
  if (!key) return new Map();

  // Hash all handles
  const hashToHandle = new Map<string, string>();
  const hashes: string[] = [];
  for (const handle of rawHandles) {
    if (localCheckCache.has(handle)) continue; // Already checked
    const hash = await hmacHex(handle.toLowerCase(), key);
    hashToHandle.set(hash, handle);
    hashes.push(hash);
  }

  if (hashes.length === 0) {
    // All were cached — gather results from local cache
    const results = new Map<string, FlaggedAccountCacheEntry>();
    for (const handle of rawHandles) {
      const cached = localCheckCache.get(handle);
      if (cached) results.set(handle, cached);
    }
    return results;
  }

  const response = await sendToSW<ShieldCacheBulkResponse>('SHIELD_CHECK_ACCOUNTS_BULK', {
    author_id_hashes: hashes,
  });

  const results = new Map<string, FlaggedAccountCacheEntry>();

  // Process response and update local cache
  for (const hash of hashes) {
    const handle = hashToHandle.get(hash)!;
    const entry = response?.results?.[hash] ?? null;
    localCheckCache.set(handle, entry);
    if (entry) results.set(handle, entry);
  }

  // Also include previously cached results
  for (const handle of rawHandles) {
    const cached = localCheckCache.get(handle);
    if (cached && !results.has(handle)) {
      results.set(handle, cached);
    }
  }

  // Evict oldest if over limit
  while (localCheckCache.size > LOCAL_CHECK_CACHE_MAX) {
    const firstKey = localCheckCache.keys().next().value;
    if (firstKey !== undefined) localCheckCache.delete(firstKey);
    else break;
  }

  return results;
}

// ── Visual indicators ──────────────────────────────────────────────────────

/**
 * Get the ring color for a given severity.
 */
function severityColor(severity: ShieldSeverity): string {
  switch (severity) {
    case 'critical':
      return '#dc2626'; // red-600
    case 'high':
      return '#dc2626'; // red-600
    case 'medium':
      return '#d97706'; // amber-600
    case 'low':
      return '#6b7280'; // gray-500
  }
}

/**
 * Determine if the indicator should be always visible or hover-only.
 */
function isAlwaysVisible(severity: ShieldSeverity): boolean {
  return severity === 'critical' || severity === 'high';
}

/**
 * Apply a colored ring around an avatar element in the feed.
 */
function applyAvatarRing(avatarEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
  const color = severityColor(entry.s);
  const alwaysShow = isAlwaysVisible(entry.s);

  // The avatar container — usually the parent of the img element
  const container =
    (avatarEl.closest('[data-testid="Tweet-User-Avatar"]') as HTMLElement) ??
    avatarEl.parentElement;
  if (!container) return;

  container.style.outline = `3px solid ${color}`;
  container.style.outlineOffset = '2px';
  container.style.borderRadius = '50%';

  if (!alwaysShow) {
    // Medium/Low — show ring on hover only
    container.style.outline = 'none';
    container.addEventListener('mouseenter', () => {
      container.style.outline = `3px solid ${color}`;
    });
    container.addEventListener('mouseleave', () => {
      container.style.outline = 'none';
    });
  }

  // Add small warning badge next to the avatar
  if (alwaysShow) {
    const badge = document.createElement('div');
    badge.className = SHIELD_BADGE_CLASS;
    Object.assign(badge.style, {
      position: 'absolute',
      top: '-2px',
      right: '-2px',
      width: '14px',
      height: '14px',
      borderRadius: '50%',
      background: color,
      border: '2px solid white',
      zIndex: '10',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '8px',
      color: 'white',
      fontWeight: '700',
      pointerEvents: 'none',
    });
    badge.textContent = '!';

    // Ensure parent is positioned for absolute badge
    if (!container.style.position || container.style.position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(badge);
  }

  // Add tooltip on hover
  addTooltip(container, entry);
}

/**
 * Add a hover tooltip showing why the account is flagged.
 */
function addTooltip(targetEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
  let tooltipEl: HTMLElement | null = null;

  targetEl.addEventListener('mouseenter', () => {
    tooltipEl = document.createElement('div');
    tooltipEl.className = SHIELD_TOOLTIP_CLASS;

    const lines: string[] = [
      `Shield Alert (${entry.s.toUpperCase()})`,
      `Automation: ${(entry.a * 100).toFixed(0)}%`,
      `Coordination: ${(entry.c * 100).toFixed(0)}%`,
    ];
    if (entry.cam.length > 0) {
      lines.push(`Campaigns: ${entry.cam.length}`);
    }
    if (entry.r) {
      lines.push(entry.r);
    }

    tooltipEl.textContent = lines.join(' | ');

    Object.assign(tooltipEl.style, {
      position: 'absolute',
      bottom: 'calc(100% + 8px)',
      left: '50%',
      transform: 'translateX(-50%)',
      background: 'rgba(15, 15, 20, 0.95)',
      color: '#e5e7eb',
      padding: '6px 10px',
      borderRadius: '6px',
      fontSize: '11px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      lineHeight: '1.4',
      whiteSpace: 'nowrap',
      zIndex: '2147483647',
      pointerEvents: 'none',
      maxWidth: '350px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
    });

    // Colored left border matching severity
    tooltipEl.style.borderLeft = `3px solid ${severityColor(entry.s)}`;

    if (!targetEl.style.position || targetEl.style.position === 'static') {
      targetEl.style.position = 'relative';
    }
    targetEl.appendChild(tooltipEl);
  });

  targetEl.addEventListener('mouseleave', () => {
    if (tooltipEl) {
      tooltipEl.remove();
      tooltipEl = null;
    }
  });
}

/**
 * Inject a warning banner at the top of a profile page.
 */
function injectProfileBanner(entry: FlaggedAccountCacheEntry): void {
  // Don't inject twice
  if (document.getElementById(SHIELD_BANNER_ID)) return;

  const color = severityColor(entry.s);
  const banner = document.createElement('div');
  banner.id = SHIELD_BANNER_ID;

  Object.assign(banner.style, {
    position: 'relative',
    width: '100%',
    padding: '10px 16px',
    background: `linear-gradient(135deg, ${color}15, ${color}08)`,
    borderBottom: `2px solid ${color}`,
    color: '#e5e7eb',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '13px',
    lineHeight: '1.5',
    zIndex: '100',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  });

  const icon = document.createElement('span');
  icon.textContent = '\u26A0'; // Warning symbol
  icon.style.fontSize = '16px';
  icon.style.color = color;
  banner.appendChild(icon);

  const text = document.createElement('span');
  const parts = [`Shield Alert: This account is flagged`];
  if (entry.a > 0) parts.push(`automation: ${(entry.a * 100).toFixed(0)}%`);
  if (entry.c > 0) parts.push(`coordination: ${(entry.c * 100).toFixed(0)}%`);
  text.textContent = parts.join(' \u2014 ');
  text.style.color = '#d1d5db';
  banner.appendChild(text);

  // Insert at the top of the primary column
  const primaryColumn = document.querySelector('div[data-testid="primaryColumn"]');
  if (primaryColumn) {
    primaryColumn.insertBefore(banner, primaryColumn.firstChild);
  }
}

// ── DOM observation ────────────────────────────────────────────────────────

/**
 * Extract author handles from tweet articles in the feed.
 * Reuses the same selectors as the twitter.adapter.ts.
 */
function extractHandlesFromArticle(article: Element): string | null {
  // Author handle is in the User-Name testid area
  const handleEl = article.querySelector('div[data-testid="User-Name"] a[href*="/"]');
  if (!handleEl) return null;

  // Extract from href: /{handle}
  const href = (handleEl as HTMLAnchorElement).href;
  const match = href.match(/x\.com\/([^/?]+)/);
  if (!match) return null;

  const handle = match[1]!.toLowerCase();
  // Filter out non-user paths
  if (
    ['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i'].includes(handle)
  ) {
    return null;
  }
  return handle;
}

/**
 * Check if we're on a profile page and return the handle if so.
 */
function getProfilePageHandle(): string | null {
  const path = window.location.pathname;
  const match = path.match(/^\/([^/?]+)\/?$/);
  if (!match) return null;
  const handle = match[1]!.toLowerCase();
  if (
    ['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i'].includes(handle)
  ) {
    return null;
  }
  return handle;
}

/**
 * Process a single article element: extract the handle, check if flagged,
 * and apply visual indicators if so.
 */
async function processArticle(article: Element): Promise<void> {
  if (article.hasAttribute(SHIELD_ATTR)) return;
  article.setAttribute(SHIELD_ATTR, 'checked');

  const handle = extractHandlesFromArticle(article);
  if (!handle) return;

  const entry = await checkHandle(handle);
  if (!entry) return;

  // Find the avatar element within this article
  const avatarEl =
    (article.querySelector('[data-testid="Tweet-User-Avatar"]') as HTMLElement) ??
    (article.querySelector('img[src*="profile_images"]')?.parentElement as HTMLElement);

  if (avatarEl) {
    applyAvatarRing(avatarEl, entry);
  }
}

/**
 * Process profile page — check if the profile belongs to a flagged account
 * and inject a warning banner if so.
 */
async function processProfilePage(): Promise<void> {
  const handle = getProfilePageHandle();
  if (!handle) return;

  const entry = await checkHandle(handle);
  if (!entry) return;

  injectProfileBanner(entry);
}

/**
 * Scan the current page for tweet articles and process them.
 * Called on initial load and periodically when new content appears.
 */
function scanVisibleArticles(): void {
  const articles = document.querySelectorAll(`article[data-testid="tweet"]:not([${SHIELD_ATTR}])`);
  for (const article of articles) {
    processArticle(article);
  }
}

// ── MutationObserver ───────────────────────────────────────────────────────

let shieldObserver: MutationObserver | null = null;

/**
 * Start watching for new tweet articles added to the DOM.
 * Uses the same MutationObserver pattern as observation.collector.ts.
 */
function startObserver(): void {
  const feedSelector = 'div[data-testid="primaryColumn"] section[role="region"]';
  const feedEl = document.querySelector(feedSelector);

  if (!feedEl) {
    // Feed not rendered yet — retry
    requestIdleCallback(() => startObserver(), { timeout: 3000 });
    return;
  }

  shieldObserver = new MutationObserver((mutations) => {
    let hasNewArticles = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (
          node.matches('article[data-testid="tweet"]') ||
          node.querySelector('article[data-testid="tweet"]')
        ) {
          hasNewArticles = true;
          break;
        }
      }
      if (hasNewArticles) break;
    }

    if (hasNewArticles) {
      // Debounce: batch process after a short delay to let the DOM settle
      if (pendingLookupTimer) clearTimeout(pendingLookupTimer);
      pendingLookupTimer = setTimeout(() => {
        scanVisibleArticles();
      }, 150);
    }
  });

  shieldObserver.observe(feedEl, { childList: true, subtree: true });
  console.log(LOG_PREFIX, 'MutationObserver started on feed');

  // Initial scan of already-visible articles
  scanVisibleArticles();
}

/**
 * Handle navigation within the SPA — profile pages need special treatment.
 * X is a SPA so we watch for URL changes via the popstate event and
 * MutationObserver on the title element.
 */
function watchNavigation(): void {
  let lastPath = window.location.pathname;

  // Use a MutationObserver on the <title> as a reliable SPA navigation detector
  const titleEl = document.querySelector('title');
  if (titleEl) {
    const titleObserver = new MutationObserver(() => {
      const currentPath = window.location.pathname;
      if (currentPath !== lastPath) {
        lastPath = currentPath;
        onNavigate();
      }
    });
    titleObserver.observe(titleEl, { childList: true });
  }

  // Also listen for popstate (back/forward)
  window.addEventListener('popstate', () => {
    const currentPath = window.location.pathname;
    if (currentPath !== lastPath) {
      lastPath = currentPath;
      onNavigate();
    }
  });
}

function onNavigate(): void {
  // Remove old profile banner if navigating away
  const oldBanner = document.getElementById(SHIELD_BANNER_ID);
  if (oldBanner) oldBanner.remove();

  // Check if we're on a profile page
  processProfilePage();
}

// ── Cache invalidation listener ────────────────────────────────────────────

/**
 * Listen for cache updates from the service worker.
 * When the flagged accounts cache is refreshed, clear the local check cache
 * and re-scan visible articles.
 */
function watchCacheUpdates(): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes['dissipate_flagged_accounts']) {
      console.log(LOG_PREFIX, 'Flagged accounts cache updated — re-scanning');
      localCheckCache.clear();
      // Remove old shield attributes so articles get re-checked
      document.querySelectorAll(`[${SHIELD_ATTR}]`).forEach((el) => {
        el.removeAttribute(SHIELD_ATTR);
        // Remove badges
        el.querySelectorAll(`.${SHIELD_BADGE_CLASS}`).forEach((b) => b.remove());
      });
      // Remove profile banner
      document.getElementById(SHIELD_BANNER_ID)?.remove();
      // Re-scan
      scanVisibleArticles();
      processProfilePage();
    }
  });
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Initialize the Shield overlay system.
 * Call from bootstrap.ts after the page has started loading.
 */
export function initShieldOverlay(): void {
  console.log(LOG_PREFIX, 'Initializing');
  startObserver();
  watchNavigation();
  watchCacheUpdates();
  processProfilePage();
}
```

- [ ] **Step 2: Commit**

```bash
git add extension/src/content-scripts/shield-overlay.ts
git commit -m "feat(extension): add Shield in-page overlay — avatar rings, profile banners, tooltips"
```

---

## Task 8: Interaction Reporter Content Script

**Files:**

- New: `extension/src/content-scripts/interaction-reporter.ts`

This module detects when the user performs interactions (like, reply, retweet) on X and reports them to the Shield API. These create `relationship: 'interaction'` entries in the `user_graph` table so Shield can alert if an interacted account gets flagged later.

- [ ] **Step 1: Create interaction-reporter.ts**

```typescript
// extension/src/content-scripts/interaction-reporter.ts
/// <reference types="chrome"/>

import type { InteractionReport } from '../shared/types/shield.types';
import { importHmacKey, hmacHex } from '../shared/crypto/hmac';
import { ConfigManager } from '../background/config.manager';

const LOG_PREFIX = '[Shield Interactions]';

// Debounce/dedup: track recent interactions to avoid double-reporting.
// Key format: `${type}:${postId}` — value: timestamp of last report.
const recentInteractions = new Map<string, number>();
const DEDUP_WINDOW_MS = 30_000; // 30 seconds
const MAX_RECENT = 200;

let hmacKey: CryptoKey | null = null;
let hmacKeyPromise: Promise<CryptoKey | null> | null = null;

async function getHmacKey(): Promise<CryptoKey | null> {
  if (hmacKey) return hmacKey;
  if (hmacKeyPromise) return hmacKeyPromise;
  hmacKeyPromise = (async () => {
    try {
      const configManager = new ConfigManager();
      const keyBytes = await configManager.getHmacKeyBytes();
      if (!keyBytes) return null;
      hmacKey = await importHmacKey(keyBytes);
      return hmacKey;
    } catch {
      return null;
    }
  })();
  return hmacKeyPromise;
}

/**
 * Extract the post ID from a tweet article element.
 */
function extractPostId(article: Element): string | null {
  const link = article.querySelector<HTMLAnchorElement>('a[href*="/status/"]');
  if (!link) return null;
  const match = link.href.match(/\/status\/(\d+)/);
  return match?.[1] ?? null;
}

/**
 * Extract the author handle from a tweet article element.
 */
function extractAuthorHandle(article: Element): string | null {
  const handleEl = article.querySelector('div[data-testid="User-Name"] a[href*="/"]');
  if (!handleEl) return null;
  const href = (handleEl as HTMLAnchorElement).href;
  const match = href.match(/x\.com\/([^/?]+)/);
  if (!match) return null;
  const handle = match[1]!.toLowerCase();
  if (
    ['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i'].includes(handle)
  ) {
    return null;
  }
  return handle;
}

/**
 * Report an interaction to the API via the service worker.
 */
async function reportInteraction(
  interactionType: InteractionReport['interaction_type'],
  rawAuthorHandle: string,
  rawPostId: string
): Promise<void> {
  // Dedup check
  const dedupeKey = `${interactionType}:${rawPostId}`;
  const now = Date.now();
  const lastReported = recentInteractions.get(dedupeKey) ?? 0;
  if (now - lastReported < DEDUP_WINDOW_MS) return;
  recentInteractions.set(dedupeKey, now);

  // Evict old entries
  if (recentInteractions.size > MAX_RECENT) {
    const cutoff = now - DEDUP_WINDOW_MS;
    for (const [key, ts] of recentInteractions) {
      if (ts < cutoff) recentInteractions.delete(key);
    }
  }

  const key = await getHmacKey();
  if (!key) return;

  const [authorIdHash, postIdHash] = await Promise.all([
    hmacHex(rawAuthorHandle.toLowerCase(), key),
    hmacHex(rawPostId, key),
  ]);

  const report: InteractionReport = {
    platform: 'x_twitter',
    target_author_id_hash: authorIdHash,
    target_post_id_hash: postIdHash,
    interaction_type: interactionType,
    observed_at: new Date().toISOString(),
  };

  try {
    chrome.runtime.sendMessage({ type: 'SHIELD_REPORT_INTERACTION', payload: report }, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // Extension context invalidated — ignore
  }
}

/**
 * Handle click events on interaction buttons within tweet articles.
 * Delegated from the document level for efficiency.
 */
function handleInteractionClick(event: Event): void {
  const target = event.target as HTMLElement;
  if (!target) return;

  // Find the closest interaction button by data-testid
  const likeBtn = target.closest('[data-testid="like"], [data-testid="unlike"]');
  const retweetBtn = target.closest('[data-testid="retweet"]');
  const replyBtn = target.closest('[data-testid="reply"]');

  let interactionType: InteractionReport['interaction_type'] | null = null;
  let buttonEl: Element | null = null;

  if (likeBtn) {
    interactionType = 'like';
    buttonEl = likeBtn;
  } else if (retweetBtn) {
    interactionType = 'retweet';
    buttonEl = retweetBtn;
  } else if (replyBtn) {
    interactionType = 'reply';
    buttonEl = replyBtn;
  }

  if (!interactionType || !buttonEl) return;

  // Walk up to the tweet article
  const article = buttonEl.closest('article[data-testid="tweet"]');
  if (!article) return;

  const postId = extractPostId(article);
  const authorHandle = extractAuthorHandle(article);

  if (postId && authorHandle) {
    reportInteraction(interactionType, authorHandle, postId);
  }
}

/**
 * Initialize the interaction reporter.
 * Uses event delegation on the document body to capture clicks on
 * like/retweet/reply buttons without needing to attach listeners to each tweet.
 */
export function initInteractionReporter(): void {
  // Use capture phase to detect clicks before X's own handlers potentially
  // modify the DOM (e.g., the like button changing from "like" to "unlike").
  document.addEventListener('click', handleInteractionClick, true);
  console.log(LOG_PREFIX, 'Initialized — listening for interaction clicks');
}
```

- [ ] **Step 2: Commit**

```bash
git add extension/src/content-scripts/interaction-reporter.ts
git commit -m "feat(extension): add interaction reporter — detects likes, replies, retweets for Shield"
```

---

## Task 9: Service Worker — Interaction Report Forwarding

**Files:**

- Modify: `extension/src/background/service-worker.ts`

Add a message handler that receives interaction reports from the content script and forwards them to the API.

- [ ] **Step 1: Add SHIELD_REPORT_INTERACTION case to routeMessage**

In the `routeMessage` function's `switch (message.type)` block, add this case alongside the other `SHIELD_*` cases added in Task 6:

```typescript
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
```

- [ ] **Step 2: Commit**

```bash
git add extension/src/background/service-worker.ts
git commit -m "feat(extension): forward Shield interaction reports to API"
```

---

## Task 10: Bootstrap Integration

**Files:**

- Modify: `extension/src/content-scripts/bootstrap.ts`

Wire the shield-overlay and interaction-reporter into the bootstrap script that runs on X pages.

- [ ] **Step 1: Add imports at the top of bootstrap.ts**

After the existing imports (after the `dom-filter` import line), add:

```typescript
import { initShieldOverlay } from './shield-overlay';
import { initInteractionReporter } from './interaction-reporter';
```

- [ ] **Step 2: Initialize Shield modules at the end of the file**

After the existing `window.addEventListener('message', ...)` handler (at the very end of the file), add:

```typescript
// ── Shield overlay + interaction reporter ──────────────────────────────────
// Separate from observation collection — these modules provide active protection
// by highlighting flagged accounts and tracking user interactions.

initShieldOverlay();
initInteractionReporter();
```

- [ ] **Step 3: Commit**

```bash
git add extension/src/content-scripts/bootstrap.ts
git commit -m "feat(extension): wire Shield overlay and interaction reporter into bootstrap"
```

---

## Task 11: Build Verification and Smoke Test

- [ ] **Step 1: Verify TypeScript compilation**

```bash
cd extension && npx tsc --noEmit
```

Fix any type errors before proceeding.

- [ ] **Step 2: Build the extension**

```bash
cd extension && npm run build
```

- [ ] **Step 3: Load in Chrome and verify**

Manual verification steps:

1. Load the unpacked extension from `extension/dist/`
2. Open the service worker devtools (chrome://extensions > Dissipate > service worker)
3. Verify no console errors on startup
4. Confirm `[Shield WS]` log appears (should show "No JWT token — skipping" if not authenticated)
5. Confirm `[Shield Cache]` log appears (should show "No JWT — skipping cache sync")
6. Open x.com and verify no console errors from shield-overlay or interaction-reporter
7. Confirm the observation collector still works (existing functionality not broken)

- [ ] **Step 4: Commit final state**

```bash
git add -A
git commit -m "feat(extension): complete Shield integration — WS alerts, overlays, interaction reporting"
```

---

## Summary of Changes

| Component                  | What it does                                                                                  | Files                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **Type definitions**       | Shared types for alerts, cache, interactions, WS messages                                     | `extension/src/shared/types/shield.types.ts`            |
| **ConfigManager**          | JWT token, WS gateway URL, Shield toggle storage                                              | `extension/src/background/config.manager.ts`            |
| **Manifest**               | `notifications` permission, WebSocket CSP                                                     | `extension/manifest.json`                               |
| **WebSocket client**       | Connects to gateway, authenticates, receives alerts, creates OS notifications, handles clicks | `extension/src/background/shield-ws.ts`                 |
| **Flagged accounts cache** | Periodic sync from API, in-memory + chrome.storage, bulk/single lookups                       | `extension/src/background/shield-cache.ts`              |
| **Service worker routing** | Message handlers for all Shield operations, RPC extensions                                    | `extension/src/background/service-worker.ts`            |
| **In-page overlay**        | MutationObserver, avatar rings, profile banners, tooltips, severity-based styling             | `extension/src/content-scripts/shield-overlay.ts`       |
| **Interaction reporter**   | Click event delegation, dedup, HMAC hashing, API forwarding                                   | `extension/src/content-scripts/interaction-reporter.ts` |
| **Bootstrap**              | Initialize overlay + reporter on X pages                                                      | `extension/src/content-scripts/bootstrap.ts`            |

### Dependency Order

Tasks must be implemented in order (1-11). The dependency chain is:

1. **Types** (no deps)
2. **ConfigManager** (no deps)
3. **Manifest** (no deps)
4. **WebSocket client** (depends on 1, 2)
5. **Flagged accounts cache** (depends on 1, 2)
6. **Service worker integration** (depends on 4, 5)
7. **Shield overlay** (depends on 1)
8. **Interaction reporter** (depends on 1)
9. **SW interaction forwarding** (depends on 8)
10. **Bootstrap** (depends on 7, 8)
11. **Verification** (depends on all)

Tasks 1-3 are independent and can be parallelized. Tasks 4-5 are independent and can be parallelized. Tasks 7-8 are independent and can be parallelized.
