/// <reference types="chrome"/>
/**
 * Translates a `StoredObservation` (or a batch) into an `ENQUEUE_UPLOAD`
 * message envelope and dispatches it via `chrome.runtime.sendMessage`.
 *
 * This module does NOT import the sync module directly — it communicates
 * through the message bus so the inter-module boundary is preserved.
 */

import type { StoredObservation } from './types';

/** The message type consumed by the sync module's `ENQUEUE_UPLOAD` handler.
 *  Field is `batch` to match sync/handlers.ts, which reads `payload.batch`. */
export interface EnqueueUploadMessage {
  type: 'ENQUEUE_UPLOAD';
  payload: {
    batch: StoredObservation[];
  };
}

/**
 * Sends `observations` to the service-worker via an `ENQUEUE_UPLOAD` message.
 * Errors from a closed extension context are silently swallowed.
 */
export function enqueueUpload(observations: StoredObservation[]): void {
  if (observations.length === 0) return;

  const message: EnqueueUploadMessage = {
    type: 'ENQUEUE_UPLOAD',
    payload: { batch: observations },
  };

  try {
    chrome.runtime.sendMessage(message, () => {
      void chrome.runtime.lastError; // suppress "no listener" errors
    });
  } catch {
    // Extension context invalidated — drop silently
  }
}
