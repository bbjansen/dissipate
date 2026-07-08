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

import { apiBaseUrlStore } from '../../storage/kv/namespaces/auth-keys.kv';

import { clearJwtToken, getJwtToken } from './auth';
import { getTier } from './tier';

const DEFAULT_API_BASE_URL = 'https://api.dissipate.com';

export interface ConfigManagerLike {
  getJwtToken(): Promise<string | null>;
  getTier(): Promise<number>;
  getApiBaseUrl(): Promise<string>;
  clearJwtToken(): Promise<void>;
}

export const configManager: ConfigManagerLike = {
  getJwtToken,
  getTier: async () => await getTier(),
  getApiBaseUrl: async () => (await apiBaseUrlStore.get()) ?? DEFAULT_API_BASE_URL,
  clearJwtToken,
};
