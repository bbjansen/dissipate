/// <reference types="chrome"/>

// MV3 Service Workers terminate after ~30s of inactivity.
// chrome.alarms is the only reliable keep-alive mechanism — it wakes the SW
// on a schedule. No persistent background page is available in MV3.
const KEEPALIVE_ALARM = 'dissipate_keepalive';

chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // No-op: alarm wakes the SW; nothing to do for Tier 1.
  }
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const result = routeMessage(message as MessageEnvelope);
  sendResponse(result);
  return true; // Keep message channel open for async handlers
});

export interface MessageEnvelope {
  type: string;
  payload: unknown;
}

export interface RoutingResult {
  handled: boolean;
  error?: string;
}

/**
 * Routes an incoming chrome.runtime message to its handler.
 * Exported for unit testing; not part of the extension public API.
 */
export function routeMessage(message: MessageEnvelope): RoutingResult {
  switch (message.type) {
    case 'OBSERVATION_BATCH':
      // Forward to pipeline worker. Worker spawn + full dispatch wired in Task 2/3.
      return { handled: true };

    case 'SELECTOR_VALIDATION':
      console.debug('[Dissipate SW] Selector validation:', message.payload);
      return { handled: true };

    default:
      return { handled: false, error: `Unknown message type: ${message.type}` };
  }
}
