/// <reference types="chrome"/>

import { importHmacKey, hmacHex } from '../../shared/crypto/hmac';
import type { InteractionReport } from '../../shared/types/shield.types';

/**
 * Dependencies injected at init time. The reporter avoids a direct import
 * from modules/config to respect the cross-module boundary; the entry-point
 * supplies the HMAC bytes getter from the composition root.
 */
export interface InteractionReporterDeps {
  getRawBytes: () => Promise<number[] | null>;
}

let deps: InteractionReporterDeps | null = null;

const LOG_PREFIX = '[Shield Interactions]';

// Debounce/dedup: track recent interactions to avoid double-reporting.
// Key format: `${type}:${postId}` — value: timestamp of last report.
const recentInteractions = new Map<string, number>();
const DEDUP_WINDOW_MS = 30_000; // 30 seconds
const DEDUP_CLEANUP_INTERVAL_MS = 60_000; // 60 seconds
const MAX_RECENT = 200;

let hmacKey: CryptoKey | null = null;
let hmacKeyPromise: Promise<CryptoKey | null> | null = null;
let dedupCleanupTimer: ReturnType<typeof setInterval> | null = null;
let abortController: AbortController | null = null;

/** Test-IDs that represent undo/negative actions — skip reporting these. */
const NEGATIVE_TEST_IDS = new Set(['unlike', 'unretweet']);

async function getHmacKey(): Promise<CryptoKey | null> {
  if (hmacKey) return hmacKey;
  if (hmacKeyPromise) return hmacKeyPromise;
  hmacKeyPromise = (async () => {
    try {
      const rawBytes = await deps?.getRawBytes();
      if (!rawBytes) return null;
      const buffer = new Uint8Array(rawBytes).buffer;
      hmacKey = await importHmacKey(buffer);
      return hmacKey;
    } catch {
      hmacKeyPromise = null;
      return null;
    }
  })();
  return hmacKeyPromise;
}

/**
 * Purge dedup entries older than the dedup window.
 */
function cleanupDedupMap(): void {
  const cutoff = Date.now() - DEDUP_WINDOW_MS;
  for (const [key, ts] of recentInteractions) {
    if (ts < cutoff) recentInteractions.delete(key);
  }
}

/**
 * Extract the post ID from a tweet article element.
 */
function extractPostId(article: Element): string | null {
  const link = article.querySelector<HTMLAnchorElement>('a[href*="/status/"]');
  if (!link) return null;
  const match = link.href.match(/\/status\/(\d+)/);
  return match?.[1] ?? null;
}

/**
 * Extract the author handle from a tweet article element.
 */
function extractAuthorHandle(article: Element): string | null {
  const handleEl = article.querySelector('div[data-testid="User-Name"] a[href*="/"]');
  if (!handleEl) return null;
  const href = (handleEl as HTMLAnchorElement).href;
  const match = href.match(/x\.com\/([^/?]+)/);
  if (!match) return null;
  const handle = match[1]!.toLowerCase();
  if (['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i'].includes(handle)) {
    return null;
  }
  return handle;
}

/**
 * Report an interaction to the API via the service worker.
 */
async function reportInteraction(
  interactionType: InteractionReport['interaction_type'],
  rawAuthorHandle: string,
  rawPostId: string,
): Promise<void> {
  // Dedup check
  const dedupeKey = `${interactionType}:${rawPostId}`;
  const now = Date.now();
  const lastReported = recentInteractions.get(dedupeKey) ?? 0;
  if (now - lastReported < DEDUP_WINDOW_MS) return;
  recentInteractions.set(dedupeKey, now);

  // Evict old entries
  if (recentInteractions.size > MAX_RECENT) {
    const cutoff = now - DEDUP_WINDOW_MS;
    for (const [key, ts] of recentInteractions) {
      if (ts < cutoff) recentInteractions.delete(key);
    }
  }

  const key = await getHmacKey();
  if (!key) return;

  const [authorIdHash, postIdHash] = await Promise.all([
    hmacHex(rawAuthorHandle.toLowerCase(), key),
    hmacHex(rawPostId, key),
  ]);

  const report: InteractionReport = {
    platform: 'x_twitter',
    target_author_id_hash: authorIdHash,
    target_post_id_hash: postIdHash,
    interaction_type: interactionType,
    observed_at: new Date().toISOString(),
  };

  try {
    chrome.runtime.sendMessage(
      { type: 'SHIELD_REPORT_INTERACTION', payload: report },
      () => {
        if (chrome.runtime.lastError) {
          console.debug(LOG_PREFIX, 'sendMessage failed:', chrome.runtime.lastError.message);
        }
      },
    );
  } catch (err) {
    console.debug(LOG_PREFIX, 'sendMessage threw (context likely invalidated):', err);
  }
}

/**
 * Handle click events on interaction buttons within tweet articles.
 * Delegated from the document level for efficiency.
 */
function handleInteractionClick(event: Event): void {
  const target = event.target as HTMLElement;
  if (!target) return;

  // Find the closest interaction button by data-testid
  const likeBtn = target.closest('[data-testid="like"], [data-testid="unlike"]');
  const retweetBtn = target.closest('[data-testid="retweet"], [data-testid="unretweet"]');
  const replyBtn = target.closest('[data-testid="reply"]');

  let interactionType: InteractionReport['interaction_type'] | null = null;
  let buttonEl: Element | null = null;

  if (likeBtn) {
    // Skip negative actions (unlike = user is removing their like)
    if (NEGATIVE_TEST_IDS.has(likeBtn.getAttribute('data-testid') ?? '')) return;
    interactionType = 'like';
    buttonEl = likeBtn;
  } else if (retweetBtn) {
    if (NEGATIVE_TEST_IDS.has(retweetBtn.getAttribute('data-testid') ?? '')) return;
    interactionType = 'retweet';
    buttonEl = retweetBtn;
  } else if (replyBtn) {
    interactionType = 'reply';
    buttonEl = replyBtn;
  }

  if (!interactionType || !buttonEl) return;

  // Walk up to the tweet article
  const article = buttonEl.closest('article[data-testid="tweet"]');
  if (!article) return;

  const postId = extractPostId(article);
  const authorHandle = extractAuthorHandle(article);

  if (postId && authorHandle) {
    reportInteraction(interactionType, authorHandle, postId);
  }
}

/**
 * Initialize the interaction reporter.
 * Uses event delegation on the document body to capture clicks on
 * like/retweet/reply buttons without needing to attach listeners to each tweet.
 */
export function initInteractionReporter(injected: InteractionReporterDeps): void {
  // Tear down any previous instance to avoid duplicate listeners.
  destroyInteractionReporter();

  deps = injected;

  abortController = new AbortController();

  // Use capture phase to detect clicks before X's own handlers potentially
  // modify the DOM (e.g., the like button changing from "like" to "unlike").
  document.addEventListener('click', handleInteractionClick, {
    capture: true,
    signal: abortController.signal,
  });

  // Periodically clean up stale dedup entries to prevent unbounded growth.
  dedupCleanupTimer = setInterval(cleanupDedupMap, DEDUP_CLEANUP_INTERVAL_MS);

  console.log(LOG_PREFIX, 'Initialized — listening for interaction clicks');
}

/**
 * Tear down the interaction reporter, removing the event listener and
 * stopping the dedup cleanup timer.
 */
export function destroyInteractionReporter(): void {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  if (dedupCleanupTimer !== null) {
    clearInterval(dedupCleanupTimer);
    dedupCleanupTimer = null;
  }
  recentInteractions.clear();
  console.log(LOG_PREFIX, 'Destroyed — stopped listening for interaction clicks');
}
