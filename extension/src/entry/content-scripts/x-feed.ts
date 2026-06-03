/// <reference types="chrome"/>
/* eslint-disable no-restricted-syntax -- content script isolated world; KV namespace layer not available here */

// The MAIN world fetch interceptor (content-scripts/interceptor.js) is
// registered via chrome.scripting.registerContentScripts in service-worker.ts.
// That API injects directly into V8 and is not subject to the page's CSP.
// Nothing to do here for injection -- this script is the isolated-world bridge.

import { keyManager } from '../../modules/config';
import { initInteractionReporter } from '../../modules/diagnostics/interaction-reporter';
import type { ObservationFields } from '../../modules/shield/feed-filter';
import { initFilterRules, evaluateRules, evaluateRulesDetailed } from '../../modules/shield/feed-filter';
import { FeedOverlayUI } from '../../modules/shield/feed-overlay';
import { initShieldOverlay } from '../../modules/shield/init';
import { platformRegistry } from '../../platform/platform.registry';
import { TwitterAdapter } from '../../platform/twitter/twitter.adapter';
import { hideTweetByPostId, flagTweetByPostId, clearAllFilterDecorations, findTweetArticle } from '../../platform/twitter/twitter.dom';
import { sha256Hex } from '../../shared/crypto/hmac';
import type { RawObservation } from '../../shared/types/observation.types';

// Register the Twitter/X adapter for the hostnames served by X Corp.
platformRegistry.register(new TwitterAdapter(), ['x.com', 'twitter.com']);

/**
 * Send a typed message to the service worker and return the response data.
 */
function sendToSW<T>(type: string, payload: unknown): Promise<T | null> {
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

// ── Bot score overlay ────────────────────────────────────────────────────
// FeedOverlayUI renders bot-score badges on individual tweet articles.
// The bot score is sourced from the server's ML ensemble (automation_score)
// which is synced into the local accounts table by shield-score-sync.ts.
const feedOverlay = new FeedOverlayUI();

// Re-evaluate visible tweets when filter rules change (clears stale decorations).
chrome.storage.onChanged.addListener((changes) => {
  if (changes['dissipate_filter_rules']) {
    clearAllFilterDecorations();
    // Re-apply filters to any previously seen observations still in the DOM.
    // We keep a small window of recent post IDs → fields for re-evaluation.
    for (const [postId, fields] of recentObservations) {
      const action = evaluateRules(fields);
      if (action === 'hide') {
        hideTweetByPostId(postId);
      } else if (action === 'flag') {
        flagTweetByPostId(postId);
      }
      // Re-render bot score badge (hidden tweets skip rendering)
      if (action !== 'hide' && fields.botScore != null && fields.botScore >= 0.4) {
        const article = findTweetArticle(postId);
        if (article) {
          feedOverlay.render(article, {
            botScore: fields.botScore,
            coordinationAlert: null,
            showTierUpgradePrompt: false,
          });
        }
      }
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

interface AccountScores {
  automation_score: number | null;
  coordination_score: number | null;
}

/** Extract the fields needed for filter evaluation from a raw observation. */
async function extractFields(obs: RawObservation): Promise<ObservationFields> {
  // Lookup account scores from local SQLite (enriched by server for Tier 2/3)
  const scores = await sendToSW<AccountScores>('SHIELD_LOOKUP_SCORES', {
    authorId: obs.platform_author_id,
  });

  // Count identical posts by same author with same text hash
  const textHash = obs.raw_text ? await sha256Hex(obs.raw_text) : null;
  const identicalCount = textHash
    ? await sendToSW<number>('SHIELD_COUNT_IDENTICAL', {
        authorId: obs.platform_author_id,
        textHash,
      })
    : null;

  return {
    rawText: obs.raw_text || null,
    botScore: scores?.automation_score ?? null,
    coordinationScore: scores?.coordination_score ?? null,
    identicalPostCount: identicalCount ?? null,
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
async function applyFilters(batch: RawObservation[]): Promise<void> {
  const pending: Array<{
    postId: string;
    action: 'hide' | 'flag';
    ruleId: string;
    ruleType: string;
    matchedValue: string;
  }> = [];

  // Collect bot scores for overlay rendering (separate from filter actions).
  // Scores below 0.4 are hidden by FeedOverlayUI so we skip them here too.
  const botScorePending: Array<{ postId: string; botScore: number; coordinationScore: number | null }> = [];

  for (const obs of batch) {
    const fields = await extractFields(obs);
    trackObservation(obs.platform_post_id, fields);
    const result = evaluateRulesDetailed(fields);

    if (result.action === 'hide' || result.action === 'flag') {
      pending.push({
        postId: obs.platform_post_id,
        action: result.action,
        ruleId: result.matchedRule?.id ?? 'unknown',
        ruleType: result.matchedRule?.type ?? 'unknown',
        matchedValue: result.matchedValue,
      });
    }

    // Queue bot score badge if score is significant (>= 0.4 threshold).
    // Hidden tweets don't need badges -- they're not visible.
    if (fields.botScore != null && fields.botScore >= 0.4 && result.action !== 'hide') {
      botScorePending.push({
        postId: obs.platform_post_id,
        botScore: fields.botScore,
        coordinationScore: fields.coordinationScore,
      });
    }
  }

  // Apply DOM changes with retry delays (tweet DOM may not be rendered yet).
  // Track which postIds have already been applied to avoid redundant DOM mutations.
  const appliedFilters = new Set<string>();
  const appliedBadges = new Set<string>();
  const delays = [100, 400, 1200];
  for (const delay of delays) {
    setTimeout(() => {
      // Apply filter hide/flag actions
      for (const { postId, action } of pending) {
        if (appliedFilters.has(postId)) continue;
        const ok =
          action === 'hide' ? hideTweetByPostId(postId) : flagTweetByPostId(postId);
        if (ok) appliedFilters.add(postId);
      }

      // Render bot score badges on tweet articles
      for (const { postId, botScore } of botScorePending) {
        if (appliedBadges.has(postId)) continue;
        const article = findTweetArticle(postId);
        if (!article) continue;
        feedOverlay.render(article, {
          botScore,
          coordinationAlert: null,
          showTierUpgradePrompt: false,
        });
        appliedBadges.add(postId);
      }
    }, delay);
  }

  // Log audit events (fire-and-forget to service worker)
  if (pending.length > 0) {
    sendToSW('SHIELD_AUDIT_LOG', {
      events: pending.map((p) => ({
        post_id: p.postId,
        rule_id: p.ruleId,
        rule_type: p.ruleType,
        action: p.action,
        matched_value: p.matchedValue,
      })),
    }).catch(console.debug);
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
  applyFilters(batch).catch(console.debug);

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
