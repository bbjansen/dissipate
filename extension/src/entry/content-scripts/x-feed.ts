/// <reference types="chrome"/>

/**
 * X / Twitter content-script bootstrap (ISOLATED world).
 *
 * The MAIN world fetch interceptor (content-scripts/interceptor.js) is
 * registered via chrome.scripting.registerContentScripts in service-worker.ts.
 * That API injects directly into V8 and is not subject to the page's CSP.
 * Nothing to do here for injection — this script is the isolated-world bridge.
 *
 * Decomposition:
 *   - x-feed.status-bar         — auto-fading status dot UI
 *   - x-feed.sw-bridge          — chrome.runtime.sendMessage Promise wrapper
 *   - x-feed.observation-filter — score lookup + filter eval + DOM apply
 *   - x-feed (this)             — adapter registry, message bridge, init wiring
 */

import { keyManager } from '../../modules/config';
import { initInteractionReporter } from '../../modules/diagnostics/interaction-reporter';
import { initFilterRules } from '../../modules/shield/feed-filter';
import { initShieldOverlay } from '../../modules/shield/init';
import { platformRegistry } from '../../platform/platform.registry';
import { RedditAdapter } from '../../platform/reddit/reddit.adapter';
import { TwitterAdapter } from '../../platform/twitter/twitter.adapter';
import type { RawObservation } from '../../shared/types/observation.types';

import { applyFilters, subscribeToFilterRuleChanges } from './x-feed.observation-filter';
import { updateStatus } from './x-feed.status-bar';

// Register the Twitter/X adapter for the hostnames served by X Corp.
platformRegistry.register(new TwitterAdapter(), ['x.com', 'twitter.com']);

// Register the Reddit adapter for the stable old.reddit.com listing pages.
platformRegistry.register(new RedditAdapter(), ['old.reddit.com']);

// Load user-defined filter rules from chrome.storage and subscribe to changes.
// Rules are evaluated inline when observations arrive from the interceptor.
initFilterRules();
subscribeToFilterRuleChanges();

let obsTotal = 0;

// ── Isolated-world message bridge ─────────────────────────────────────────
// Receives batches posted by the MAIN world interceptor via window.postMessage,
// then forwards them to the service worker via chrome.runtime.sendMessage.

const DISSIPATE_MSG_TYPE = 'DISSIPATE_OBSERVATIONS';

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  if (!event.data || event.data.type !== DISSIPATE_MSG_TYPE) return;

  const batch: RawObservation[] = event.data.payload;
  if (!Array.isArray(batch) || batch.length === 0) return;

  obsTotal += batch.length;
  updateStatus('sending', `+${batch.length}`, obsTotal);

  // Apply filter rules to the DOM (hide/flag matching tweets)
  applyFilters(batch).catch(console.debug);

  try {
    chrome.runtime.sendMessage(
      { type: 'OBSERVATION_BATCH', payload: batch },
      (reply: { ok?: boolean; error?: { code?: string; message?: string } } | undefined) => {
        // Report success only when the router actually handled it. Previously
        // this checked only lastError (transport), so an UNKNOWN_MESSAGE /
        // handler error came back as a valid response and falsely showed "ok".
        if (chrome.runtime.lastError) {
          updateStatus('error', chrome.runtime.lastError.message ?? 'SW error', obsTotal);
        } else if (reply && reply.ok === false) {
          updateStatus('error', reply.error?.code ?? reply.error?.message ?? 'SW error', obsTotal);
        } else {
          updateStatus('ok', `${obsTotal} collected`, obsTotal);
        }
      }
    );
  } catch (err) {
    updateStatus('error', String(err), obsTotal);
  }
});

// ── Radar periodic collection trigger ────────────────────────────────────────
// The service worker sends RADAR_TRIGGER_COLLECT every 30 minutes via
// chrome.tabs.sendMessage. This triggers the MAIN world interceptor to
// re-scrape the visible timeline and forward observations through the
// normal OBSERVATION_BATCH pipeline.

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'RADAR_TRIGGER_COLLECT') {
    window.postMessage({ type: 'DISSIPATE_RADAR_COLLECT' }, '*');
    console.debug('[bootstrap] Radar collection triggered');
    sendResponse({ handled: true });
  }
  return false;
});

// ── Shield overlay + interaction reporter ──────────────────────────────────
// Separate from observation collection — these modules provide active protection
// by highlighting flagged accounts and tracking user interactions.

initShieldOverlay();
initInteractionReporter({ getRawBytes: () => keyManager.getRawBytes() });
