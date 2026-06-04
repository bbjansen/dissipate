/// <reference types="chrome"/>

/**
 * Service-worker messaging bridge for the content script.
 *
 * Wraps chrome.runtime.sendMessage in a typed Promise<T | null> that resolves
 * to null on transport errors. Used by feed-filter score lookups and the
 * audit-log fire-and-forget.
 */

export function sendToSW<T>(type: string, payload: unknown): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve((response?.data ?? response) as T);
      });
    } catch {
      resolve(null);
    }
  });
}
