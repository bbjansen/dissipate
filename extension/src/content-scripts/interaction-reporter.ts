/// <reference types="chrome"/>

import type { InteractionReport } from '../shared/types/shield.types';
import { importHmacKey, hmacHex } from '../shared/crypto/hmac';
import { ConfigManager } from '../background/config.manager';

const LOG_PREFIX = '[Shield Interactions]';

// Debounce/dedup: track recent interactions to avoid double-reporting.
// Key format: `${type}:${postId}` — value: timestamp of last report.
const recentInteractions = new Map<string, number>();
const DEDUP_WINDOW_MS = 30_000; // 30 seconds
const MAX_RECENT = 200;

let hmacKey: CryptoKey | null = null;
let hmacKeyPromise: Promise<CryptoKey | null> | null = null;

async function getHmacKey(): Promise<CryptoKey | null> {
  if (hmacKey) return hmacKey;
  if (hmacKeyPromise) return hmacKeyPromise;
  hmacKeyPromise = (async () => {
    try {
      const configManager = new ConfigManager();
      const keyBytes = await configManager.getHmacKeyBytes();
      if (!keyBytes) return null;
      hmacKey = await importHmacKey(keyBytes);
      return hmacKey;
    } catch {
      return null;
    }
  })();
  return hmacKeyPromise;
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
      () => { void chrome.runtime.lastError; },
    );
  } catch {
    // Extension context invalidated — ignore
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
  const retweetBtn = target.closest('[data-testid="retweet"]');
  const replyBtn = target.closest('[data-testid="reply"]');

  let interactionType: InteractionReport['interaction_type'] | null = null;
  let buttonEl: Element | null = null;

  if (likeBtn) {
    interactionType = 'like';
    buttonEl = likeBtn;
  } else if (retweetBtn) {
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
export function initInteractionReporter(): void {
  // Use capture phase to detect clicks before X's own handlers potentially
  // modify the DOM (e.g., the like button changing from "like" to "unlike").
  document.addEventListener('click', handleInteractionClick, true);
  console.log(LOG_PREFIX, 'Initialized — listening for interaction clicks');
}
