/// <reference types="chrome"/>

/**
 * DOM filter — hides or flags tweet elements based on filter rule outcomes.
 *
 * Operates in the ISOLATED content script world (shares the page DOM but has
 * access to chrome.* APIs). Called by bootstrap.ts after evaluating filter rules.
 */

const FILTERED_ATTR = 'data-dissipate-filtered';
const FLAG_OVERLAY_CLASS = '__dissipate_flag_overlay';

/**
 * Locate the closest `<article>` for a given platform post ID.
 *
 * X/Twitter renders tweet permalinks as `<a href="/{handle}/status/{postId}">`.
 * We find the link, then walk up to the containing article.
 */
export function findTweetArticle(postId: string): HTMLElement | null {
  // Sanitize postId to prevent CSS selector injection — only digits are valid
  const safeId = postId.replace(/[^0-9]/g, '');
  if (!safeId || safeId !== postId) return null;

  // Try anchor-based lookup first (most reliable)
  const link = document.querySelector<HTMLAnchorElement>(
    `a[href*="/status/${safeId}"]`,
  );
  if (link) {
    const article = link.closest<HTMLElement>('article[data-testid="tweet"]');
    if (article) return article;
  }

  // Fallback: look for time elements whose parent links contain the post ID
  const timeEls = document.querySelectorAll<HTMLElement>('article[data-testid="tweet"] time');
  for (const time of timeEls) {
    const anchor = time.closest('a');
    if (anchor && anchor.href.includes(`/status/${safeId}`)) {
      const article = time.closest<HTMLElement>('article[data-testid="tweet"]');
      if (article) return article;
    }
  }

  return null;
}

/**
 * Hide a tweet article by post ID. Sets display:none and marks it
 * so we don't re-process it.
 *
 * @returns `true` if the article was found (and hidden or already hidden),
 *          `false` if the DOM element was not found yet.
 */
export function hideTweetByPostId(postId: string): boolean {
  const article = findTweetArticle(postId);
  if (!article) return false;
  if (article.getAttribute(FILTERED_ATTR) === 'hide') return true;

  article.style.display = 'none';
  article.setAttribute(FILTERED_ATTR, 'hide');
  return true;
}

/**
 * Flag a tweet article with a visual warning indicator.
 * Adds a red left-border and a small overlay badge.
 *
 * @returns `true` if the article was found (and flagged or already flagged),
 *          `false` if the DOM element was not found yet.
 */
export function flagTweetByPostId(postId: string): boolean {
  const article = findTweetArticle(postId);
  if (!article) return false;
  if (article.getAttribute(FILTERED_ATTR)) return true;

  article.style.borderLeft = '3px solid #ef4444';
  article.style.position = 'relative';
  article.setAttribute(FILTERED_ATTR, 'flag');

  // Add a small warning badge in the top-right corner
  const badge = document.createElement('div');
  badge.className = FLAG_OVERLAY_CLASS;
  Object.assign(badge.style, {
    position: 'absolute',
    top: '8px',
    right: '8px',
    background: '#ef4444',
    color: '#fff',
    fontSize: '10px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '600',
    padding: '2px 6px',
    borderRadius: '4px',
    zIndex: '10',
    pointerEvents: 'none',
    lineHeight: '1.4',
  });
  badge.textContent = '⚠ Flagged';
  article.appendChild(badge);
  return true;
}

/**
 * Remove all filter decorations from previously filtered tweets.
 * Called when filter rules change so stale hide/flag states are cleared
 * before re-evaluation.
 */
export function clearAllFilterDecorations(): void {
  const filtered = document.querySelectorAll<HTMLElement>(`[${FILTERED_ATTR}]`);
  for (const el of filtered) {
    el.removeAttribute(FILTERED_ATTR);
    el.style.display = '';
    el.style.borderLeft = '';

    // Remove flag overlay badges
    const badges = el.querySelectorAll<HTMLElement>(`.${FLAG_OVERLAY_CLASS}`);
    for (const badge of badges) {
      badge.remove();
    }
  }
}
