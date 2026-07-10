/**
 * ConfigManager — bundled read-only facade for cross-module consumption.
 *
 * Other modules (notably modules/shield/score-sync) need a handful of config
 * getters at runtime: JWT, tier, API base URL, and clear-on-401. Exposing a
 * single `ConfigManagerLike` object here means the entry-point composition
 * root does not have to assemble an inline shim every time the dependency
 * graph changes.
 *
 * All getters source data through the existing typed KV namespaces, so the
 * raw `chrome.storage` access stays inside `src/storage/kv/`.
 */

import { apiBaseUrlStore, dashboardUrlStore } from '../../storage/kv/namespaces/auth-keys.kv';

import { clearJwtToken, getJwtToken } from './auth';
import { getTier } from './tier';

// Local-first default: development runs entirely on localhost and we do not own
// a production domain yet (the name is not final). A fresh install therefore
// targets the local API out of the box; when a real backend exists the dashboard
// pushes its own origin into the extension (setApiBaseUrl handshake), or the user
// sets it in the popup. Any hardcoded `*.dissipate.*` host elsewhere (CSP /
// SET_API_BASE_URL allowlist) is a PLACEHOLDER to reconcile once a domain is chosen.
const DEFAULT_API_BASE_URL = 'http://localhost:3000';
// Local-first default for the "Open Dashboard" connect action — placeholder, no
// owned domain yet (matches the API base / WS gateway local-first defaults).
const DEFAULT_DASHBOARD_URL = 'http://localhost:3002';

export interface ConfigManagerLike {
  getJwtToken(): Promise<string | null>;
  getTier(): Promise<number>;
  getApiBaseUrl(): Promise<string>;
  getDashboardUrl(): Promise<string>;
  clearJwtToken(): Promise<void>;
}

export const configManager: ConfigManagerLike = {
  getJwtToken,
  getTier: async () => await getTier(),
  getApiBaseUrl: async () => (await apiBaseUrlStore.get()) ?? DEFAULT_API_BASE_URL,
  getDashboardUrl: async () => (await dashboardUrlStore.get()) ?? DEFAULT_DASHBOARD_URL,
  clearJwtToken,
};
