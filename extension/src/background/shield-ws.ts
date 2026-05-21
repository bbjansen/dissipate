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

// Alarm name for periodic cleanup of orphaned notif_action_* storage keys
const NOTIF_CLEANUP_ALARM = 'shield_notif_cleanup';
// How long (ms) a notif_action_* key is considered valid before cleanup
const NOTIF_ACTION_TTL_MS = 5 * 60 * 1000;

let ws: WebSocket | null = null;
let reconnectAttempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let isConnecting = false;
let isShutdown = false;
let listenerRegistered = false;

/**
 * Compute reconnect delay with exponential backoff + jitter.
 * 2s, 4s, 8s, 16s, 32s, capped at 60s.
 */
function reconnectDelay(): number {
  const base = Math.min(
    RECONNECT_BASE_MS * Math.pow(2, reconnectAttempts),
    RECONNECT_MAX_MS,
  );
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

  // Store the action_url + creation timestamp so we can open it when the
  // notification is clicked and clean up stale keys via the alarm.
  const actionUrlKey = `notif_action_${notifId}`;
  chrome.storage.local.set({
    [actionUrlKey]: { url: alert.action_url, created: Date.now() },
  });
}

/**
 * Handle notification click — open dashboard to the alert's action_url.
 */
function handleNotificationClick(notifId: string): void {
  if (!notifId.startsWith(NOTIF_PREFIX)) return;

  const actionUrlKey = `notif_action_${notifId}`;
  chrome.storage.local.get(actionUrlKey, async (data) => {
    const entry = data[actionUrlKey] as { url?: string; created?: number } | string | undefined;
    // Support both new shape ({ url, created }) and bare string (legacy)
    const actionPath = typeof entry === 'string' ? entry : entry?.url;
    chrome.notifications.clear(notifId);
    chrome.storage.local.remove(actionUrlKey);

    const configManager = new ConfigManager();
    const apiBaseUrl = await configManager.getApiBaseUrl();
    // Dashboard URL is the API base URL's origin (same host, different path)
    const dashboardOrigin = new URL(apiBaseUrl).origin;
    const targetUrl = actionPath
      ? `${dashboardOrigin}${actionPath}`
      : dashboardOrigin;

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
      console.debug(LOG_PREFIX, 'Unknown message type:', (msg as unknown as Record<string, unknown>).type);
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
  console.log(LOG_PREFIX, `Reconnecting in ${Math.round(delay / 1000)}s (attempt ${reconnectAttempts})`);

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
    console.log(LOG_PREFIX, 'No JWT token — skipping WebSocket connection (user not authenticated)');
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

    ws.onopen = async () => {
      isConnecting = false;
      console.log(LOG_PREFIX, 'Connected — sending auth');
      // Re-read the JWT at connect-time so reconnects never send a stale token
      const freshToken = await new ConfigManager().getJwtToken();
      if (!freshToken) {
        console.warn(LOG_PREFIX, 'JWT disappeared before auth could be sent — closing');
        ws?.close(1000, 'no token');
        return;
      }
      ws!.send(JSON.stringify({
        type: 'auth',
        token: freshToken,
      }));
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
 * Scan chrome.storage.local for orphaned `notif_action_*` keys older than
 * NOTIF_ACTION_TTL_MS and remove them. Called from the periodic alarm.
 */
function cleanupOrphanedNotifActions(): void {
  chrome.storage.local.get(null, (items) => {
    const now = Date.now();
    const keysToRemove: string[] = [];

    for (const key of Object.keys(items)) {
      if (!key.startsWith('notif_action_')) continue;

      const entry = items[key] as { url?: string; created?: number } | string | undefined;
      // Legacy bare-string entries have no timestamp — always clean them up
      if (typeof entry === 'string') {
        keysToRemove.push(key);
        continue;
      }

      const created = (entry as { created?: number })?.created ?? 0;
      if (now - created > NOTIF_ACTION_TTL_MS) {
        keysToRemove.push(key);
      }
    }

    if (keysToRemove.length > 0) {
      console.log(LOG_PREFIX, `Cleaning up ${keysToRemove.length} orphaned notif_action_* keys`);
      chrome.storage.local.remove(keysToRemove);
    }
  });
}

/**
 * Initialize the Shield WebSocket system.
 * Call once from the service worker's top-level scope.
 * Sets up the notification click handler and begins connection.
 */
export function initShieldWs(): void {
  // Guard against duplicate listener registration (MV3 service worker can re-run)
  if (!listenerRegistered) {
    listenerRegistered = true;

    // Handle notification clicks
    chrome.notifications.onClicked.addListener(handleNotificationClick);

    // Periodic alarm to clean up orphaned notif_action_* storage keys
    chrome.alarms.create(NOTIF_CLEANUP_ALARM, { periodInMinutes: 5 });
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === NOTIF_CLEANUP_ALARM) {
        cleanupOrphanedNotifActions();
      }
    });
  }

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
