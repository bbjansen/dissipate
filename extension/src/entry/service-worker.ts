/// <reference types="chrome"/>
/**
 * entry/service-worker.ts — Composition root for the extension background.
 *
 * This file is intentionally thin: it wires together the module singletons
 * and registers the messaging router. All domain logic lives inside the
 * modules under src/modules/.
 *
 * Replaces: src/background/service-worker.ts (kept alive until Phase 8 sweep).
 */

import { createRouter } from '../messaging/router';
import {
  authoriseMessage,
  configHandlers,
  configManager,
  ensureCollectorEnrolled,
  keyManager,
  getJwtToken,
  getTier,
} from '../modules/config';
import { diagnosticsHandlers } from '../modules/diagnostics';
import { createObservationHandlers, ObservationRepo, AccountRepo } from '../modules/observations';
import { shieldHandlers, startShieldScoreSync, initFilterAuditTable } from '../modules/shield';
import { syncHandlers, wsClient, drainUploadQueue, uploadJob } from '../modules/sync';
import { openSqlite } from '../storage/sqlite/driver';
import type { SqliteDriver } from '../storage/sqlite/driver';
import { runMigrations } from '../storage/sqlite/migration-runner';
import { wsGatewayUrlStore } from '../storage/kv/namespaces/auth-keys.kv';

// Local-first default — no production domain is owned yet (name not final).
// Overridable via wsGatewayUrlStore. Only used for tier-2+ live sync.
const DEFAULT_WS_GATEWAY_URL = 'ws://localhost:3001/ws';

import { createRpcHandlers } from './rpc-methods';
import { createPopupHandlers } from './popup-handlers';

// ── Alarms ────────────────────────────────────────────────────────────────────

const KEEPALIVE_ALARM = 'dissipate_keepalive';

// Ensure the keepalive alarm exists without duplicating on every SW restart.
chrome.alarms.get(KEEPALIVE_ALARM, (existing) => {
  if (!existing) chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // Keep the SW warm; retry collector enrollment until it succeeds (network /
    // server hiccups on first run must not be fatal); and drain any queued
    // uploads so transient failures retry on the ~25s cadence.
    ensureCollectorEnrollment().catch(console.error);
    drainUploadQueue(uploadJob).catch(console.error);
  }
});

// ── Collector enrollment ────────────────────────────────────────────────────

let enrollmentSettled = false;

function extensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return '0.0.0';
  }
}

/**
 * Ensures the extension holds a collector key. Idempotent and safe to call
 * repeatedly: once a key is stored (or freshly enrolled) it flips a latch and
 * becomes a no-op. Failures are swallowed so the keepalive alarm can retry.
 */
async function ensureCollectorEnrollment(): Promise<void> {
  if (enrollmentSettled) return;
  const apiBaseUrl = await configManager.getApiBaseUrl();
  const result = await ensureCollectorEnrolled({
    apiBaseUrl,
    extensionVersion: extensionVersion(),
  });
  if (result.collectorHash) {
    enrollmentSettled = true;
    if (result.enrolled) {
      console.log('[Dissipate SW] Collector enrolled; X-API-Key ready');
    }
  }
}

// ── Interceptor registration ──────────────────────────────────────────────────

async function ensureInterceptorRegistered(): Promise<void> {
  try {
    await chrome.scripting.registerContentScripts([
      {
        id: 'dissipate-main-world-interceptor',
        matches: [
          '*://x.com/*',
          '*://twitter.com/*',
          '*://bsky.app/*',
          '*://mastodon.social/*',
          '*://hachyderm.io/*',
          '*://infosec.exchange/*',
          '*://mastodon.online/*',
          '*://fosstodon.org/*',
        ],
        js: ['content-scripts/interceptor.js'],
        world: 'MAIN',
        runAt: 'document_start',
        persistAcrossSessions: true,
      },
    ]);
    console.log('[Dissipate SW] Main world interceptor registered');
  } catch (err) {
    const msg = String(err);
    if (msg.includes('Duplicate script ID') || msg.includes('already registered')) {
      console.log('[Dissipate SW] Interceptor already registered');
    } else {
      console.error('[Dissipate SW] Failed to register interceptor:', err);
    }
  }
}

// ── Count helpers (no built-in count on repos) ────────────────────────────────

async function countRows(db: SqliteDriver, table: string): Promise<number> {
  const rows = await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
  return rows[0]?.n ?? 0;
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────

(async () => {
  // 1. Open / migrate the local SQLite database
  const db = await openSqlite();
  await runMigrations(db);

  // Initialise the filter audit table (idempotent)
  await initFilterAuditTable(db);

  // 2. Ensure the HMAC installation key exists (creates on first run)
  await keyManager.getOrCreate().catch(console.error);

  // 3. Build observation handlers with injected DB dependencies
  const obsRepo = new ObservationRepo(db);
  const accRepo = new AccountRepo(db);

  const observationHandlers = createObservationHandlers({
    // The non-extractable HMAC key (IDB-backed, ADR-006), used directly via
    // subtle.sign. getRawBytes() is a legacy content-script path that is never
    // populated for a non-extractable key — reading it returned null and made
    // every batch throw "HMAC key not available".
    getHmacKey: async () => keyManager.getOrCreate(),
    upsertObservation: (obs) => obsRepo.upsert(obs),
    upsertAccount: (account) =>
      accRepo.upsert(account as import('../modules/observations').StoredAccount),
    incrementObsCount: (hash) => accRepo.incrementObsCount(hash),
    countObservations: () => countRows(db, 'observations'),
    countAccounts: () => countRows(db, 'accounts'),
    getTier: () => getTier(),
  });

  // 4. Build and start the message router. The policy gates privileged
  //    messages on sender identity — without it a compromised content script
  //    could send SET_TIER / ROTATE_KEYS / SET_JWT_TOKEN and the SW would
  //    accept them.
  const router = createRouter({ policy: authoriseMessage });
  router.register(
    configHandlers,
    syncHandlers,
    observationHandlers,
    shieldHandlers,
    diagnosticsHandlers,
    // Popup-facing handlers needing SW deps (GET_STATS snapshot, CLEAR_DATA wipe).
    createPopupHandlers({ db, version: extensionVersion() }),
    // Generic dashboard RPC bridge — dispatches { method, params } to local reads.
    createRpcHandlers({ db, version: extensionVersion() })
  );
  router.listen();

  // Enroll the collector (obtain X-API-Key) as early as possible. Non-fatal:
  // retried on each keepalive tick until it succeeds.
  await ensureCollectorEnrollment().catch(console.error);

  // 5. Start the sync WebSocket transport (connects when JWT + Tier 2+ available)
  const jwtToken = await getJwtToken();
  const tier = await getTier();
  if (jwtToken && tier >= 2) {
    const gatewayUrl = (await wsGatewayUrlStore.get()) ?? DEFAULT_WS_GATEWAY_URL;
    wsClient.connect(gatewayUrl, jwtToken);
  }

  // 6. Start shield score sync (WS message decode + periodic API sync)
  startShieldScoreSync(wsClient, configManager, async () => db);

  // 7. Register interceptor on install and startup
  chrome.runtime.onInstalled.addListener(() => {
    ensureInterceptorRegistered().catch(console.error);
    keyManager.getOrCreate().catch(console.error);
    console.log('[Dissipate] Extension installed/updated');
  });

  ensureInterceptorRegistered().catch(console.error);

  console.log('[Dissipate SW] Composition root initialised');
})().catch(console.error);
