/**
 * Feed observer — MutationObserver lifecycle for the X/Twitter feed.
 *
 * Watches the primary column's region for newly-added tweet articles and
 * notifies the caller via the `onPostVisible` callback. Makes no DOM writes
 * and holds no shield state — it is a pure observation harness.
 *
 * Also tracks SPA navigation (popstate + title MutationObserver) so callers
 * can respond to route changes within the X SPA.
 *
 * Ported from the observer/navigation sections of
 * content-scripts/shield-overlay.ts.
 */

import { TWITTER_FEED_ROOT_SELECTOR, TWITTER_ARTICLE_SELECTOR } from '../../platform/twitter/twitter.selectors';

import type { PostVisibleCallback } from './types';

const LOG_PREFIX = '[Shield FeedObserver]';

const FEED_SELECTOR = TWITTER_FEED_ROOT_SELECTOR;
const TWEET_SELECTOR = TWITTER_ARTICLE_SELECTOR;

// ── Module-level state ─────────────────────────────────────────────────────

let feedObserver: MutationObserver | null = null;
let titleObserver: MutationObserver | null = null;
let pendingDebounce: ReturnType<typeof setTimeout> | null = null;

let onPostVisibleCb: PostVisibleCallback | null = null;
let onNavigateCb: (() => void) | null = null;

let lastPath = typeof window !== 'undefined' ? window.location.pathname : '';
let observerStarted = false;

// ── Navigation helpers ─────────────────────────────────────────────────────

function handlePopstate(): void {
  const current = window.location.pathname;
  if (current !== lastPath) {
    lastPath = current;
    onNavigateCb?.();
  }
}

function scanArticles(): void {
  if (!onPostVisibleCb) return;
  const articles = document.querySelectorAll(TWEET_SELECTOR);
  for (const article of articles) {
    onPostVisibleCb(article);
  }
}

// ── Public API ─────────────────────────────────────────────────────────────

export interface FeedObserverOptions {
  /** Called whenever a new (or newly visible) tweet article is detected. */
  onPostVisible: PostVisibleCallback;
  /**
   * Called whenever the SPA navigates to a new path.
   * Profile pages need separate handling; the caller decides what to do.
   */
  onNavigate?: () => void;
}

/**
 * Start watching the X feed for new tweet articles.
 *
 * If the feed element is not yet rendered (early DOMContentLoaded),
 * retries via `requestIdleCallback` up to the browser default timeout.
 *
 * Safe to call multiple times — subsequent calls are no-ops until
 * `stopFeedObserver()` is called.
 */
export function startFeedObserver(options: FeedObserverOptions): void {
  if (observerStarted) return;

  onPostVisibleCb = options.onPostVisible;
  onNavigateCb = options.onNavigate ?? null;
  lastPath = window.location.pathname;

  _attachFeedObserver();
  _attachNavigationWatcher();
}

/**
 * Stop the feed observer and clean up all listeners.
 */
export function stopFeedObserver(): void {
  if (feedObserver) {
    feedObserver.disconnect();
    feedObserver = null;
    console.log(LOG_PREFIX, 'MutationObserver stopped');
  }
  if (titleObserver) {
    titleObserver.disconnect();
    titleObserver = null;
  }
  if (pendingDebounce !== null) {
    clearTimeout(pendingDebounce);
    pendingDebounce = null;
  }
  window.removeEventListener('popstate', handlePopstate);
  onPostVisibleCb = null;
  onNavigateCb = null;
  observerStarted = false;
}

// ── Internals ──────────────────────────────────────────────────────────────

function _attachFeedObserver(): void {
  const feedEl = document.querySelector(FEED_SELECTOR);

  if (!feedEl) {
    // Feed not rendered yet — retry at idle time
    if (typeof requestIdleCallback !== 'undefined') {
      requestIdleCallback(() => _attachFeedObserver(), { timeout: 3000 });
    } else {
      setTimeout(() => _attachFeedObserver(), 500);
    }
    return;
  }

  observerStarted = true;

  feedObserver = new MutationObserver((mutations) => {
    let hasNew = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (
          node.matches(TWEET_SELECTOR) ||
          node.querySelector(TWEET_SELECTOR)
        ) {
          hasNew = true;
          break;
        }
      }
      if (hasNew) break;
    }

    if (hasNew) {
      if (pendingDebounce !== null) clearTimeout(pendingDebounce);
      pendingDebounce = setTimeout(() => {
        pendingDebounce = null;
        scanArticles();
      }, 150);
    }
  });

  feedObserver.observe(feedEl, { childList: true, subtree: true });
  console.log(LOG_PREFIX, 'MutationObserver started on feed');

  // Initial scan for already-rendered articles
  scanArticles();
}

function _attachNavigationWatcher(): void {
  // Title MutationObserver — reliable SPA navigation detector for X
  const titleEl = document.querySelector('title');
  if (titleEl) {
    titleObserver = new MutationObserver(() => {
      const current = window.location.pathname;
      if (current !== lastPath) {
        lastPath = current;
        onNavigateCb?.();
      }
    });
    titleObserver.observe(titleEl, { childList: true });
  }

  window.addEventListener('popstate', handlePopstate);
}
