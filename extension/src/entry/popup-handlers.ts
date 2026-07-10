/// <reference types="chrome"/>
/**
 * entry/popup-handlers.ts — service-worker message handlers the popup calls
 * that need the SW's own dependencies (SQLite DB + config), which cannot be
 * serialised across the postMessage boundary. Registered as a deps-closured
 * factory (like createRpcHandlers).
 *
 * - GET_STATS       → rich ExtensionStats snapshot for the popup dashboard.
 * - CLEAR_DATA      → wipe the local observation corpus.
 * - ENROLL_COLLECTOR → enrol against the configured API on demand (first-run
 *   "connect" action when no collector id is configured yet).
 *
 * (These message types lost their handlers in the messaging-router refactor,
 * leaving the popup calling types nothing handled — "Unable to load stats" and
 * a no-op "Clear data". This restores them against the current router contract.)
 */

import { defineHandlers, type HandlerMap } from '../messaging/handler-registry';
import {
  configManager,
  ensureCollectorEnrolled,
  getCollectorHash,
  getDebugMode,
} from '../modules/config';
import type { ExtensionStats } from '../modules/diagnostics/types';
import { lastSyncTimeStore, pendingSyncStore } from '../storage/kv/namespaces/sync-timestamps.kv';
import type { SqliteDriver } from '../storage/sqlite/driver';
import { getStats } from './rpc-reads';

export interface PopupHandlerDeps {
  db: SqliteDriver;
  version: string;
}

export function createPopupHandlers(deps: PopupHandlerDeps): HandlerMap {
  return defineHandlers({
    GET_STATS: async () => {
      const dbStats = await getStats(deps.db, deps.version);
      const [collectorHash, apiBaseUrl, dashboardUrl, debug, lastSyncTime, pendingSync] =
        await Promise.all([
          getCollectorHash(),
          configManager.getApiBaseUrl(),
          configManager.getDashboardUrl(),
          getDebugMode(),
          lastSyncTimeStore.get(),
          pendingSyncStore.get(),
        ]);

      const stats: ExtensionStats = {
        totalObservations: dbStats.total,
        todayObservations: dbStats.today,
        weekObservations: dbStats.week,
        topPlatforms: dbStats.platforms,
        coordinationAlerts: dbStats.alerts,
        // Backend (server-pushed) alerts arrive over the sync channel; 0 until
        // a tier-2+ sync populates them.
        backendAlerts: 0,
        lastSyncTime: lastSyncTime ?? null,
        pendingSync: pendingSync ?? 0,
        tier: (dbStats.tier === 2 || dbStats.tier === 3 ? dbStats.tier : 1) as 1 | 2 | 3,
        collectorHash,
        apiBaseUrl,
        dashboardUrl,
        extensionVersion: deps.version,
        debug,
        // The debug panel fetches its own DebugStats lazily (GET_DEBUG_STATS).
        debugStats: null,
      };

      return { data: stats };
    },

    ENROLL_COLLECTOR: async () => {
      // First-run "connect": enrol against the configured API. Idempotent —
      // ensureCollectorEnrolled returns the existing key if already enrolled.
      const result = await ensureCollectorEnrolled({
        apiBaseUrl: await configManager.getApiBaseUrl(),
        extensionVersion: deps.version,
      });
      return { data: { enrolled: result.enrolled, collectorHash: result.collectorHash } };
    },

    CLEAR_DATA: async () => {
      // Wipe the locally-collected corpus. Config/identity (collector key, tier,
      // API base) is intentionally preserved — this clears observations, not the
      // enrollment. filter_audit is created at startup so the DELETE is safe.
      await deps.db.exec(
        'DELETE FROM observations; DELETE FROM accounts; DELETE FROM filter_audit;'
      );
      return { data: { cleared: true } };
    },
  });
}
