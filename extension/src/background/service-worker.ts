/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { getStore } from './store';
import { routeMessage } from './message-router';
import { initShieldWs } from './shield-ws';
import { initShieldCache } from './shield-cache';
import { initFilterAuditTable, getUnsentAuditEvents, pruneOldAuditEvents } from './shield-audit';
import { initShieldScoreSync } from './shield-score-sync';
import { initHandleResolver } from './handle-resolver';
import { initRadarScrape, handleRadarScrapeAlarm } from './radar-scrape';
import type { MessageEnvelope, RoutingResult, ExtensionStats } from './types';

// Re-export types for consumers (popup, tests)
export type { MessageEnvelope, RoutingResult, ExtensionStats };

// MV3 Service Workers terminate after ~30s of inactivity.
// chrome.alarms is the only reliable keep-alive mechanism.
const KEEPALIVE_ALARM = 'dissipate_keepalive';
const AUDIT_SYNC_ALARM = 'dissipate_shield_audit_sync';
const AUDIT_LAST_SYNC_KEY = 'dissipate_shield_audit_last_sync';

// Ensure alarms exist without duplicating on every SW restart.
// chrome.alarms.get returns undefined if the alarm doesn't exist yet.
chrome.alarms.get(KEEPALIVE_ALARM, (existing) => {
  if (!existing) chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // No-op: alarm wakes the SW.
  }
});

// Dev-only: seed the test collector hash on first install.
const DEV_COLLECTOR_HASH = 'test-collector-dev-key-hash-64chars-xxxxxxxxxxxxxxxxxxxxxxxxxx';

chrome.runtime.onInstalled.addListener(async () => {
  await ensureHmacKey().catch(console.error);
  await ensureDevCollectorHash().catch(console.error);
  await ensureInterceptorRegistered().catch(console.error);
  console.log('[Dissipate] Extension installed/updated -- HMAC key, collector hash, interceptor registered');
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

// Initialize Radar periodic timeline scrape (30-min interval)
initRadarScrape();

// Set up periodic audit event upload to server (Tier 2/3)
chrome.alarms.get(AUDIT_SYNC_ALARM, (existing) => {
  if (!existing) {
    chrome.alarms.create(AUDIT_SYNC_ALARM, {
      delayInMinutes: 2,
      periodInMinutes: 15,
    });
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUDIT_SYNC_ALARM) {
    syncAuditEventsToServer();
  }
  if (alarm.name === 'radar-scrape') {
    handleRadarScrapeAlarm();
  }
});

// Register the MAIN world fetch interceptor via chrome.scripting.
// This bypasses the page's CSP -- unlike <script> tag injection, Chrome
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

/**
 * Ensures the installation HMAC key exists. The non-extractable CryptoKey
 * lives in IndexedDB (HIGH-9); first call after upgrade migrates any
 * legacy raw-bytes entry transparently. Also primes the legacy raw-bytes
 * cache so content-script callers that cannot reach SW IDB continue to
 * function during the migration window.
 */
export async function ensureHmacKey(): Promise<void> {
  const configManager = new ConfigManager();
  await configManager.getOrCreateHmacKey();
  // Maintain legacy raw-bytes storage for content-script callers that
  // cannot read the SW IndexedDB (they live on x.com origin). The bytes
  // here are only readable inside the extension's own chrome.storage area.
  const bytes = await configManager.getHmacKeyBytes();
  if (!bytes) {
    const tempKey = await crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']
    );
    const exported = await crypto.subtle.exportKey('raw', tempKey);
    await configManager.setHmacKeyBytes(exported as ArrayBuffer);
  }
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

// Message listener -- delegates to the message router.
// `sender` is forwarded so the router can enforce CRITICAL-5 sender-identity
// gating (privileged messages must come from internal extension contexts,
// never from a compromised content script).
chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  routeMessage(message as MessageEnvelope, ensureHmacKey, sender).then(sendResponse).catch(err => {
    sendResponse({ handled: false, error: String(err) });
  });
  return true; // Keep message channel open for async handlers
});
