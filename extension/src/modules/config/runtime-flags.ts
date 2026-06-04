/**
 * runtime-flags.ts — Debug-mode and other runtime toggles.
 *
 * All flags are stored in chrome.storage.local via the typed KV namespace.
 */

import { debugEnabledStore } from '../../storage/kv/namespaces/runtime-flags.kv';

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns whether debug mode is enabled. Defaults to false.
 */
export async function getDebugMode(): Promise<boolean> {
  return (await debugEnabledStore.get()) ?? false;
}

/**
 * Enables or disables debug mode. When enabled, the service worker exposes
 * identity-map lookups and additional debug stats.
 */
export async function setDebugMode(enabled: boolean): Promise<void> {
  await debugEnabledStore.set(enabled);
}
