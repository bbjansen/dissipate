/// <reference types="chrome"/>

import type {
  FlaggedAccountCacheEntry,
  ShieldCacheResponse,
  ShieldCacheBulkResponse,
  ShieldSeverity,
} from '../shared/types/shield.types';
import { importHmacKey, hmacHex } from '../shared/crypto/hmac';
import { ConfigManager } from '../background/config.manager';

const LOG_PREFIX = '[Shield Overlay]';
const SHIELD_ATTR = 'data-dissipate-shield';
const SHIELD_TOOLTIP_CLASS = '__dissipate_shield_tooltip';
const SHIELD_BANNER_ID = '__dissipate_shield_banner';
const SHIELD_BADGE_CLASS = '__dissipate_shield_badge';

// Debounce timer for batch lookups from DOM mutations
let pendingLookupTimer: ReturnType<typeof setTimeout> | null = null;

// Cache of already-checked handles to avoid repeated message passing.
// Maps raw handle -> { flagged, entry } or null (checked but not flagged).
const localCheckCache = new Map<string, FlaggedAccountCacheEntry | null>();
const LOCAL_CHECK_CACHE_MAX = 500;

// HMAC key loaded once — needed to hash raw handles before sending to SW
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
    } catch (err) {
      console.error(LOG_PREFIX, 'Failed to load HMAC key:', err);
      return null;
    }
  })();

  return hmacKeyPromise;
}

/**
 * Send a message to the service worker and get the response.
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

/**
 * Check a single handle against the flagged accounts cache.
 * Hashes the handle with HMAC before querying.
 */
async function checkHandle(rawHandle: string): Promise<FlaggedAccountCacheEntry | null> {
  // Check local cache first
  if (localCheckCache.has(rawHandle)) {
    return localCheckCache.get(rawHandle) ?? null;
  }

  const key = await getHmacKey();
  if (!key) return null;

  const hash = await hmacHex(rawHandle.toLowerCase(), key);
  const result = await sendToSW<ShieldCacheResponse>('SHIELD_CHECK_ACCOUNT', { author_id_hash: hash });

  const entry = result?.flagged ? result.entry : null;

  // Store in local cache
  localCheckCache.set(rawHandle, entry);
  if (localCheckCache.size > LOCAL_CHECK_CACHE_MAX) {
    const firstKey = localCheckCache.keys().next().value;
    if (firstKey !== undefined) localCheckCache.delete(firstKey);
  }

  return entry;
}

// ── Visual indicators ──────────────────────────────────────────────────────

/**
 * Get the ring color for a given severity.
 */
function severityColor(severity: ShieldSeverity): string {
  switch (severity) {
    case 'critical': return '#dc2626'; // red-600
    case 'high': return '#dc2626';     // red-600
    case 'medium': return '#d97706';   // amber-600
    case 'low': return '#6b7280';      // gray-500
  }
}

/**
 * Determine if the indicator should be always visible or hover-only.
 */
function isAlwaysVisible(severity: ShieldSeverity): boolean {
  return severity === 'critical' || severity === 'high';
}

/**
 * Apply a colored ring around an avatar element in the feed.
 */
function applyAvatarRing(avatarEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
  const color = severityColor(entry.s);
  const alwaysShow = isAlwaysVisible(entry.s);

  // The avatar container — usually the parent of the img element
  const container = avatarEl.closest('[data-testid="Tweet-User-Avatar"]') as HTMLElement
    ?? avatarEl.parentElement;
  if (!container) return;

  container.style.outline = `3px solid ${color}`;
  container.style.outlineOffset = '2px';
  container.style.borderRadius = '50%';

  if (!alwaysShow) {
    // Medium/Low — show ring on hover only
    container.style.outline = 'none';
    container.addEventListener('mouseenter', () => {
      container.style.outline = `3px solid ${color}`;
    });
    container.addEventListener('mouseleave', () => {
      container.style.outline = 'none';
    });
  }

  // Add small warning badge next to the avatar
  if (alwaysShow) {
    const badge = document.createElement('div');
    badge.className = SHIELD_BADGE_CLASS;
    Object.assign(badge.style, {
      position: 'absolute',
      top: '-2px',
      right: '-2px',
      width: '14px',
      height: '14px',
      borderRadius: '50%',
      background: color,
      border: '2px solid white',
      zIndex: '10',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '8px',
      color: 'white',
      fontWeight: '700',
      pointerEvents: 'none',
    });
    badge.textContent = '!';

    // Ensure parent is positioned for absolute badge
    if (!container.style.position || container.style.position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(badge);
  }

  // Add tooltip on hover
  addTooltip(container, entry);
}

/**
 * Add a hover tooltip showing why the account is flagged.
 */
function addTooltip(targetEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
  let tooltipEl: HTMLElement | null = null;

  targetEl.addEventListener('mouseenter', () => {
    tooltipEl = document.createElement('div');
    tooltipEl.className = SHIELD_TOOLTIP_CLASS;

    const lines: string[] = [
      `Shield Alert (${entry.s.toUpperCase()})`,
      `Automation: ${(entry.a * 100).toFixed(0)}%`,
      `Coordination: ${(entry.c * 100).toFixed(0)}%`,
    ];
    if (entry.cam.length > 0) {
      lines.push(`Campaigns: ${entry.cam.length}`);
    }
    if (entry.r) {
      lines.push(entry.r);
    }

    tooltipEl.textContent = lines.join(' | ');

    Object.assign(tooltipEl.style, {
      position: 'absolute',
      bottom: 'calc(100% + 8px)',
      left: '50%',
      transform: 'translateX(-50%)',
      background: 'rgba(15, 15, 20, 0.95)',
      color: '#e5e7eb',
      padding: '6px 10px',
      borderRadius: '6px',
      fontSize: '11px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      lineHeight: '1.4',
      whiteSpace: 'nowrap',
      zIndex: '2147483647',
      pointerEvents: 'none',
      maxWidth: '350px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
    });

    // Colored left border matching severity
    tooltipEl.style.borderLeft = `3px solid ${severityColor(entry.s)}`;

    if (!targetEl.style.position || targetEl.style.position === 'static') {
      targetEl.style.position = 'relative';
    }
    targetEl.appendChild(tooltipEl);
  });

  targetEl.addEventListener('mouseleave', () => {
    if (tooltipEl) {
      tooltipEl.remove();
      tooltipEl = null;
    }
  });
}

/**
 * Inject a warning banner at the top of a profile page.
 */
function injectProfileBanner(entry: FlaggedAccountCacheEntry): void {
  // Don't inject twice
  if (document.getElementById(SHIELD_BANNER_ID)) return;

  const color = severityColor(entry.s);
  const banner = document.createElement('div');
  banner.id = SHIELD_BANNER_ID;

  Object.assign(banner.style, {
    position: 'relative',
    width: '100%',
    padding: '10px 16px',
    background: `linear-gradient(135deg, ${color}15, ${color}08)`,
    borderBottom: `2px solid ${color}`,
    color: '#e5e7eb',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '13px',
    lineHeight: '1.5',
    zIndex: '100',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  });

  const icon = document.createElement('span');
  icon.textContent = '\u26A0'; // Warning symbol
  icon.style.fontSize = '16px';
  icon.style.color = color;
  banner.appendChild(icon);

  const text = document.createElement('span');
  const parts = [`Shield Alert: This account is flagged`];
  if (entry.a > 0) parts.push(`automation: ${(entry.a * 100).toFixed(0)}%`);
  if (entry.c > 0) parts.push(`coordination: ${(entry.c * 100).toFixed(0)}%`);
  text.textContent = parts.join(' \u2014 ');
  text.style.color = '#d1d5db';
  banner.appendChild(text);

  // Insert at the top of the primary column
  const primaryColumn = document.querySelector('div[data-testid="primaryColumn"]');
  if (primaryColumn) {
    primaryColumn.insertBefore(banner, primaryColumn.firstChild);
  }
}

// ── DOM observation ────────────────────────────────────────────────────────

/**
 * Extract author handles from tweet articles in the feed.
 * Reuses the same selectors as the twitter.adapter.ts.
 */
function extractHandlesFromArticle(article: Element): string | null {
  // Author handle is in the User-Name testid area
  const handleEl = article.querySelector('div[data-testid="User-Name"] a[href*="/"]');
  if (!handleEl) return null;

  // Extract from href: /{handle}
  const href = (handleEl as HTMLAnchorElement).href;
  const match = href.match(/x\.com\/([^/?]+)/);
  if (!match) return null;

  const handle = match[1]!.toLowerCase();
  // Filter out non-user paths
  if (['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i'].includes(handle)) {
    return null;
  }
  return handle;
}

/**
 * Check if we're on a profile page and return the handle if so.
 */
function getProfilePageHandle(): string | null {
  const path = window.location.pathname;
  const match = path.match(/^\/([^/?]+)\/?$/);
  if (!match) return null;
  const handle = match[1]!.toLowerCase();
  if (['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i'].includes(handle)) {
    return null;
  }
  return handle;
}

/**
 * Process a single article element: extract the handle, check if flagged,
 * and apply visual indicators if so.
 */
async function processArticle(article: Element): Promise<void> {
  if (article.hasAttribute(SHIELD_ATTR)) return;
  article.setAttribute(SHIELD_ATTR, 'checked');

  const handle = extractHandlesFromArticle(article);
  if (!handle) return;

  const entry = await checkHandle(handle);
  if (!entry) return;

  // Find the avatar element within this article
  const avatarEl = article.querySelector('[data-testid="Tweet-User-Avatar"]') as HTMLElement
    ?? article.querySelector('img[src*="profile_images"]')?.parentElement as HTMLElement;

  if (avatarEl) {
    applyAvatarRing(avatarEl, entry);
  }
}

/**
 * Process profile page — check if the profile belongs to a flagged account
 * and inject a warning banner if so.
 */
async function processProfilePage(): Promise<void> {
  const handle = getProfilePageHandle();
  if (!handle) return;

  const entry = await checkHandle(handle);
  if (!entry) return;

  injectProfileBanner(entry);
}

/**
 * Scan the current page for tweet articles and process them.
 * Called on initial load and periodically when new content appears.
 */
function scanVisibleArticles(): void {
  const articles = document.querySelectorAll(`article[data-testid="tweet"]:not([${SHIELD_ATTR}])`);
  for (const article of articles) {
    processArticle(article);
  }
}

// ── MutationObserver ───────────────────────────────────────────────────────

let shieldObserver: MutationObserver | null = null;

/**
 * Start watching for new tweet articles added to the DOM.
 * Uses the same MutationObserver pattern as observation.collector.ts.
 */
function startObserver(): void {
  const feedSelector = 'div[data-testid="primaryColumn"] section[role="region"]';
  const feedEl = document.querySelector(feedSelector);

  if (!feedEl) {
    // Feed not rendered yet — retry
    requestIdleCallback(() => startObserver(), { timeout: 3000 });
    return;
  }

  shieldObserver = new MutationObserver((mutations) => {
    let hasNewArticles = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches('article[data-testid="tweet"]') ||
            node.querySelector('article[data-testid="tweet"]')) {
          hasNewArticles = true;
          break;
        }
      }
      if (hasNewArticles) break;
    }

    if (hasNewArticles) {
      // Debounce: batch process after a short delay to let the DOM settle
      if (pendingLookupTimer) clearTimeout(pendingLookupTimer);
      pendingLookupTimer = setTimeout(() => {
        scanVisibleArticles();
      }, 150);
    }
  });

  shieldObserver.observe(feedEl, { childList: true, subtree: true });
  console.log(LOG_PREFIX, 'MutationObserver started on feed');

  // Initial scan of already-visible articles
  scanVisibleArticles();
}

/**
 * Handle navigation within the SPA — profile pages need special treatment.
 * X is a SPA so we watch for URL changes via the popstate event and
 * MutationObserver on the title element.
 */
function watchNavigation(): void {
  let lastPath = window.location.pathname;

  // Use a MutationObserver on the <title> as a reliable SPA navigation detector
  const titleEl = document.querySelector('title');
  if (titleEl) {
    const titleObserver = new MutationObserver(() => {
      const currentPath = window.location.pathname;
      if (currentPath !== lastPath) {
        lastPath = currentPath;
        onNavigate();
      }
    });
    titleObserver.observe(titleEl, { childList: true });
  }

  // Also listen for popstate (back/forward)
  window.addEventListener('popstate', () => {
    const currentPath = window.location.pathname;
    if (currentPath !== lastPath) {
      lastPath = currentPath;
      onNavigate();
    }
  });
}

function onNavigate(): void {
  // Remove old profile banner if navigating away
  const oldBanner = document.getElementById(SHIELD_BANNER_ID);
  if (oldBanner) oldBanner.remove();

  // Check if we're on a profile page
  processProfilePage();
}

// ── Cache invalidation listener ────────────────────────────────────────────

/**
 * Listen for cache updates from the service worker.
 * When the flagged accounts cache is refreshed, clear the local check cache
 * and re-scan visible articles.
 */
function watchCacheUpdates(): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes['dissipate_flagged_accounts']) {
      console.log(LOG_PREFIX, 'Flagged accounts cache updated — re-scanning');
      localCheckCache.clear();
      // Remove old shield attributes so articles get re-checked
      document.querySelectorAll(`[${SHIELD_ATTR}]`).forEach((el) => {
        el.removeAttribute(SHIELD_ATTR);
        // Remove badges
        el.querySelectorAll(`.${SHIELD_BADGE_CLASS}`).forEach((b) => b.remove());
      });
      // Remove profile banner
      document.getElementById(SHIELD_BANNER_ID)?.remove();
      // Re-scan
      scanVisibleArticles();
      processProfilePage();
    }
  });
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Initialize the Shield overlay system.
 * Call from bootstrap.ts after the page has started loading.
 */
export function initShieldOverlay(): void {
  console.log(LOG_PREFIX, 'Initializing');
  startObserver();
  watchNavigation();
  watchCacheUpdates();
  processProfilePage();
}
