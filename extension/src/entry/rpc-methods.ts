/// <reference types="chrome"/>
/**
 * entry/rpc-methods.ts — Generic RPC method map for the Shield dashboard.
 *
 * The dashboard talks to the extension via `window.postMessage` → the
 * dashboard-bridge content script → `chrome.runtime.sendMessage({ type: 'RPC',
 * payload: { method, params } })`. This file is the composition root: it wires
 * the local read/write functions (rpc-reads / rpc-settings) and the
 * extension-as-login handshake (rpc-handshake) into a single `RPC` router
 * handler and dispatches `payload.method`.
 *
 * Every method resolves from data the extension already holds locally, or (for
 * the handshake) talks to the configured API. Methods with no local data source
 * return a well-formed empty shape — never an error — so the consuming panel
 * renders its empty state instead of an error banner.
 */

import { defineHandlers, type HandlerMap } from '../messaging/handler-registry';
import {
  getAuditStats as getShieldAuditStats,
  getAuditEvents as getShieldAuditEvents,
  getShieldCacheStats,
} from '../modules/shield';
import type { AuditStats } from '../modules/shield';
import type { SqliteDriver } from '../storage/sqlite/driver';
import {
  clampInt,
  getStats,
  getObservations,
  getAccounts,
  getAccount,
  getAccountObservations,
  getSourceBreakdown,
  getCoActionAlerts,
  getNarratives,
  type Params,
} from './rpc-reads';
import { getSettings, updateSettings, getPersonalData } from './rpc-settings';
import {
  handleSetApiBaseUrl,
  handleGetCollectorIdentity,
  handleGetCollectorToken,
} from './rpc-handshake';

// ── Dependencies ──────────────────────────────────────────────────────────────

export interface RpcDeps {
  /** Open SQLite driver (migrated). */
  db: SqliteDriver;
  /** Extension version string surfaced in `getStats`. */
  version: string;
}

// ── Method map + router handler ────────────────────────────────────────────────

export function createRpcHandlers(deps: RpcDeps): HandlerMap {
  const methods: Record<string, (params: Params) => Promise<unknown>> = {
    getStats: () => getStats(deps.db, deps.version),
    getObservations: (p) => getObservations(deps.db, p),
    getAccounts: (p) => getAccounts(deps.db, p),
    getAccount: (p) => getAccount(deps.db, p),
    getAccountObservations: (p) => getAccountObservations(deps.db, p),
    getSourceBreakdown: () => getSourceBreakdown(deps.db),
    getCoActionAlerts: () => getCoActionAlerts(deps.db),
    getNarratives: () => Promise.resolve(getNarratives()),
    getAuditStats: (): Promise<AuditStats> => getShieldAuditStats(deps.db),
    getAuditEvents: (p) =>
      getShieldAuditEvents(
        deps.db,
        clampInt(p.limit, 50, [1, 500]),
        clampInt(p.offset, 0, [0, 1_000_000])
      ),
    getCacheStats: () => Promise.resolve(getShieldCacheStats()),
    getSettings: () => getSettings(),
    updateSettings: (p) => updateSettings(p),
    getPersonalData: () => getPersonalData(deps.db, deps.version),
    // Extension-as-login handshake (dashboard-callable).
    setApiBaseUrl: (p) => handleSetApiBaseUrl(p, deps.version),
    getCollectorIdentity: () => handleGetCollectorIdentity(),
    getCollectorToken: () => handleGetCollectorToken(),
  };

  return defineHandlers({
    RPC: async (msg) => {
      const payload = (msg as { payload?: { method?: string; params?: Params } }).payload;
      const method = payload?.method;
      const params = payload?.params ?? {};
      if (typeof method !== 'string' || !(method in methods)) {
        throw new Error(`Unknown RPC method: ${String(method)}`);
      }
      return methods[method]!(params);
    },
  });
}

/** Exported for direct unit testing of the dispatch surface. */
export const __rpcInternals = {
  getStats,
  getObservations,
  getAccounts,
  getAccount,
  getAccountObservations,
  getSourceBreakdown,
  getCoActionAlerts,
  getNarratives,
  getSettings,
  updateSettings,
  getPersonalData,
} as const;
