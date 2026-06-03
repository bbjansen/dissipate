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
import { configHandlers, keyManager, getJwtToken, getTier } from '../modules/config';
import { diagnosticsHandlers } from '../modules/diagnostics';
import { createObservationHandlers, ObservationRepo, AccountRepo } from '../modules/observations';
import { shieldHandlers, startShieldScoreSync, initFilterAuditTable } from '../modules/shield';
import { syncHandlers, wsClient } from '../modules/sync';
import { openSqlite } from '../storage/sqlite/driver';
import type { SqliteDriver } from '../storage/sqlite/driver';
import { runMigrations } from '../storage/sqlite/migration-runner';

// ── Alarms ────────────────────────────────────────────────────────────────────

const KEEPALIVE_ALARM = 'dissipate_keepalive';

// Ensure the keepalive alarm exists without duplicating on every SW restart.
chrome.alarms.get(KEEPALIVE_ALARM, (existing) => {
  if (!existing) chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // No-op: alarm fires to keep the service worker alive.
  }
});

// ── Interceptor registration ──────────────────────────────────────────────────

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

// ── ConfigManager-compatible adapter ─────────────────────────────────────────

function makeConfigManagerLike() {
  return {
    getJwtToken,
    getTier: async () => await getTier(),
    getApiBaseUrl: async (): Promise<string> => {
      const data = await new Promise<Record<string, unknown>>((resolve) => {
        // eslint-disable-next-line no-restricted-syntax -- low-level boot shim; KV module not yet wired
        chrome.storage.local.get(
          { dissipate_api_base_url: 'https://api.dissipate.io' },
          resolve,
        );
      });
      return data['dissipate_api_base_url'] as string;
    },
    clearJwtToken: async (): Promise<void> => {
      await new Promise<void>((resolve) => {
        // eslint-disable-next-line no-restricted-syntax -- low-level boot shim; KV module not yet wired
        chrome.storage.session.remove('dissipate_jwt_token', resolve);
      });
    },
  };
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
    getHmacKeyBytes: async () => {
      const nums = await keyManager.getRawBytes();
      return nums ? new Uint8Array(nums).buffer : null;
    },
    upsertObservation: (obs) => obsRepo.upsert(obs),
    upsertAccount: (account) => accRepo.upsert(account as import('../modules/observations').StoredAccount),
    incrementObsCount: (hash) => accRepo.incrementObsCount(hash),
    countObservations: () => countRows(db, 'observations'),
    countAccounts: () => countRows(db, 'accounts'),
  });

  // 4. Build and start the message router
  const router = createRouter();
  router.register(
    configHandlers,
    syncHandlers,
    observationHandlers,
    shieldHandlers,
    diagnosticsHandlers,
  );
  router.listen();

  // 5. Start the sync WebSocket transport (connects when JWT + Tier 2+ available)
  const jwtToken = await getJwtToken();
  const tier = await getTier();
  if (jwtToken && tier >= 2) {
    const gatewayUrl = 'wss://gateway.dissipate.io/ws';
    wsClient.connect(gatewayUrl, jwtToken);
  }

  // 6. Start shield score sync (WS message decode + periodic API sync)
  startShieldScoreSync(wsClient, makeConfigManagerLike(), async () => db);

  // 7. Register interceptor on install and startup
  chrome.runtime.onInstalled.addListener(() => {
    ensureInterceptorRegistered().catch(console.error);
    keyManager.getOrCreate().catch(console.error);
    console.log('[Dissipate] Extension installed/updated');
  });

  ensureInterceptorRegistered().catch(console.error);

  console.log('[Dissipate SW] Composition root initialised');
})().catch(console.error);
