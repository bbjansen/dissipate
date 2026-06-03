/* eslint-disable no-restricted-syntax -- runtime-flags.ts is a low-level KV primitive that wraps chrome.storage.local directly */
/**
 * runtime-flags.ts — Debug-mode and other runtime toggles.
 *
 * All flags are stored in chrome.storage.local. Only boolean flags are
 * supported here; structured config (API URL, WS URL, etc.) lives in the
 * legacy ConfigManager during the transition period.
 */

/// <reference types="chrome"/>

const KEY_DEBUG = 'dissipate_debug';

// ── Storage helpers ───────────────────────────────────────────────────────────

function localGet<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([key], (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result[key] as T | undefined);
    });
  });
}

function localSet(key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [key]: value }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns whether debug mode is enabled. Defaults to false.
 */
export async function getDebugMode(): Promise<boolean> {
  const stored = await localGet<boolean>(KEY_DEBUG);
  return stored === true;
}

/**
 * Enables or disables debug mode. When enabled, the service worker exposes
 * identity-map lookups and additional debug stats.
 */
export async function setDebugMode(enabled: boolean): Promise<void> {
  return localSet(KEY_DEBUG, enabled);
}
