/// <reference types="chrome"/>

// The MAIN world fetch interceptor (content-scripts/interceptor.js) is
// registered via chrome.scripting.registerContentScripts in service-worker.ts.
// That API injects directly into V8 and is not subject to the page's CSP.
// Nothing to do here for injection -- this script is the isolated-world bridge.

import { initFilterRules, evaluateRules } from './feed-filter';
import type { ObservationFields } from './feed-filter';
import type { RawObservation } from '../shared/types/observation.types';
import { hideTweetByPostId, flagTweetByPostId, clearAllFilterDecorations } from './dom-filter';
import { initShieldOverlay } from './shield-overlay';
import { initInteractionReporter } from './interaction-reporter';

// ── Status indicator ────────────────────────────────────────────────────────
// A minimal, auto-fading status dot that appears briefly on state changes
// (batch received, sync complete, error) then fades out. No persistent UI.

const statusBar = document.createElement('div');
statusBar.id = '__dissipate_status';

const statusShadow = statusBar.attachShadow({ mode: 'closed' });
const statusStyle = document.createElement('style');
statusStyle.textContent = `
  :host {
    position: fixed;
    bottom: 12px;
    right: 12px;
    z-index: 2147483647;
    pointer-events: none;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(15, 15, 20, 0.9);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    color: #a1a1aa;
    font-size: 10px;
    padding: 4px 8px;
    border-radius: 12px;
    line-height: 1;
    opacity: 0;
    transition: opacity 0.3s ease;
  }
  .bar.show { opacity: 0.85; }
  .bar:hover { opacity: 1; pointer-events: auto; }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .dot.ok { background: #22c55e; }
  .dot.sending { background: #f59e0b; }
  .dot.error { background: #ef4444; }
  .label { white-space: nowrap; }
`;
statusShadow.appendChild(statusStyle);

const barEl = document.createElement('div');
barEl.className = 'bar';

const dotEl = document.createElement('span');
dotEl.className = 'dot ok';

const labelEl = document.createElement('span');
labelEl.className = 'label';
labelEl.textContent = '';

barEl.appendChild(dotEl);
barEl.appendChild(labelEl);
statusShadow.appendChild(barEl);
document.documentElement.appendChild(statusBar);

let obsTotal = 0;
let fadeTimer: ReturnType<typeof setTimeout> | null = null;

const FADE_DELAY_OK = 3000;
const FADE_DELAY_ERROR = 8000;

function showBar(): void {
  barEl.classList.add('show');
  if (fadeTimer) clearTimeout(fadeTimer);
}

function scheduleFade(delayMs: number): void {
  if (fadeTimer) clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => barEl.classList.remove('show'), delayMs);
}

function updateStatus(status: 'ok' | 'sending' | 'error', detail?: string): void {
  dotEl.className = `dot ${status}`;
  labelEl.textContent = detail ?? `${obsTotal} collected`;
  showBar();

  if (status === 'ok') {
    scheduleFade(FADE_DELAY_OK);
  } else if (status === 'error') {
    scheduleFade(FADE_DELAY_ERROR);
  }
  // 'sending' stays visible until resolved
}

// ── Feed filter engine ────────────────────────────────────────────────────
// Load user-defined filter rules from chrome.storage and subscribe to changes.
// Rules are evaluated inline when observations arrive from the interceptor.

initFilterRules();

// Re-evaluate visible tweets when filter rules change (clears stale decorations).
chrome.storage.onChanged.addListener((changes) => {
  if (changes['dissipate_filter_rules']) {
    clearAllFilterDecorations();
    // Re-apply filters to any previously seen observations still in the DOM.
    // We keep a small window of recent post IDs → fields for re-evaluation.
    for (const [postId, fields] of recentObservations) {
      const action = evaluateRules(fields);
      if (action === 'hide') hideTweetByPostId(postId);
      else if (action === 'flag') flagTweetByPostId(postId);
    }
  }
});

// Sliding window of recent observations for re-evaluation on rule changes.
// Keyed by raw platform_post_id → extracted fields.
const MAX_RECENT = 200;
const recentObservations = new Map<string, ObservationFields>();

function trackObservation(postId: string, fields: ObservationFields): void {
  recentObservations.set(postId, fields);
  // Evict oldest entries when we exceed the cap
  if (recentObservations.size > MAX_RECENT) {
    const firstKey = recentObservations.keys().next().value;
    if (firstKey !== undefined) recentObservations.delete(firstKey);
  }
}

/** Extract the fields needed for filter evaluation from a raw observation. */
function extractFields(obs: RawObservation): ObservationFields {
  return {
    rawText: obs.raw_text || null,
    botScore: null,
    accountCreationDate: obs.account_creation_date ?? null,
    sourceApp: obs.source_app ?? null,
    location: obs.location ?? null,
    followers: obs.followers ?? null,
    following: obs.following ?? null,
    hasUrl: obs.has_url ?? false,
    hasMedia: obs.has_media ?? false,
    likes: obs.likes ?? 0,
    reposts: obs.reposts ?? 0,
    views: obs.views ?? 0,
    hashtags: obs.hashtags ?? [],
    obsType: obs.obs_type ?? null,
    language: obs.language ?? null,
    possiblySensitive: obs.possibly_sensitive ?? false,
    platform: obs.platform ?? null,
  };
}

/**
 * Apply filter rules to a batch of raw observations and manipulate the DOM.
 * Tweets matching a 'hide' rule are removed; 'flag' tweets get a warning badge.
 * DOM manipulation is deferred slightly to give the page time to render the tweet elements.
 */
function applyFilters(batch: RawObservation[]): void {
  const pending: Array<{ postId: string; action: 'hide' | 'flag' }> = [];

  for (const obs of batch) {
    const fields = extractFields(obs);
    trackObservation(obs.platform_post_id, fields);
    const action = evaluateRules(fields);
    if (action === 'hide' || action === 'flag') {
      pending.push({ postId: obs.platform_post_id, action });
    }
  }

  if (pending.length === 0) return;

  // The tweet DOM elements may not be rendered yet when the XHR/fetch completes.
  // Retry with increasing delays to catch late-rendering tweets.
  const delays = [100, 400, 1200];
  for (const delay of delays) {
    setTimeout(() => {
      for (const { postId, action } of pending) {
        if (action === 'hide') hideTweetByPostId(postId);
        else flagTweetByPostId(postId);
      }
    }, delay);
  }
}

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
  updateStatus('sending', `+${batch.length}`);

  // Apply filter rules to the DOM (hide/flag matching tweets)
  applyFilters(batch);

  try {
    chrome.runtime.sendMessage(
      { type: 'OBSERVATION_BATCH', payload: batch },
      () => {
        if (chrome.runtime.lastError) {
          updateStatus('error', chrome.runtime.lastError.message ?? 'SW error');
        } else {
          updateStatus('ok', `${obsTotal} collected`);
        }
      },
    );
  } catch (err) {
    updateStatus('error', String(err));
  }
});

// ── Shield overlay + interaction reporter ──────────────────────────────────
// Separate from observation collection — these modules provide active protection
// by highlighting flagged accounts and tracking user interactions.

initShieldOverlay();
initInteractionReporter();
