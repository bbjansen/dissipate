/// <reference types="chrome"/>

import type { FlaggedAccountCacheEntry, ShieldSeverity } from '../../shared/types/shield.types';

import {
  NON_USER_PATH_SEGMENTS,
  SEVERITY_ORDER,
  SHIELD_ATTR,
  SHIELD_BADGE_CLASS,
  SHIELD_BANNER_ID,
  SHIELD_TOOLTIP_CLASS,
} from './init.constants';
import { checkHandle, clearLocalCheckCache } from './shield-cache.util';
import { abortDecorationListeners, applyAvatarRing, injectProfileBanner } from './shield-visuals';

export function extractHandlesFromArticle(article: Element): string | null {
  const handleEl = article.querySelector('div[data-testid="User-Name"] a[href*="/"]');
  if (!handleEl) return null;

  const href = (handleEl as HTMLAnchorElement).href;
  const match = href.match(/x\.com\/([^/?]+)/);
  if (!match) return null;

  const handle = match[1]!.toLowerCase();
  if (NON_USER_PATH_SEGMENTS.includes(handle)) {
    return null;
  }
  return handle;
}

export function getProfilePageHandle(): string | null {
  const path = window.location.pathname;
  const match = path.match(/^\/([^/?]+)\/?$/);
  if (!match) return null;
  const handle = match[1]!.toLowerCase();
  if (NON_USER_PATH_SEGMENTS.includes(handle)) {
    return null;
  }
  return handle;
}

function passesSeverityThreshold(
  entry: FlaggedAccountCacheEntry,
  minSeverity: ShieldSeverity
): boolean {
  return SEVERITY_ORDER[entry.s] >= SEVERITY_ORDER[minSeverity];
}

export async function processArticle(article: Element, minSeverity: ShieldSeverity): Promise<void> {
  if (article.hasAttribute(SHIELD_ATTR)) return;
  article.setAttribute(SHIELD_ATTR, 'checked');

  const handle = extractHandlesFromArticle(article);
  if (!handle) return;

  const entry = await checkHandle(handle);
  if (!entry) return;

  if (!passesSeverityThreshold(entry, minSeverity)) return;

  const avatarEl =
    (article.querySelector('[data-testid="Tweet-User-Avatar"]') as HTMLElement) ??
    (article.querySelector('img[src*="profile_images"]')?.parentElement as HTMLElement);

  if (avatarEl) {
    applyAvatarRing(avatarEl, entry);
  }
}

export async function processProfilePage(minSeverity: ShieldSeverity): Promise<void> {
  const handle = getProfilePageHandle();
  if (!handle) return;

  const entry = await checkHandle(handle);
  if (!entry) return;

  if (!passesSeverityThreshold(entry, minSeverity)) return;

  injectProfileBanner(entry);
}

export function scanVisibleArticles(minSeverity: ShieldSeverity): void {
  const articles = document.querySelectorAll(`article[data-testid="tweet"]:not([${SHIELD_ATTR}])`);
  for (const article of articles) {
    processArticle(article, minSeverity);
  }
}

export function removeAllOverlays(): void {
  document.querySelectorAll(`[${SHIELD_ATTR}]`).forEach((el) => {
    el.removeAttribute(SHIELD_ATTR);

    el.querySelectorAll('[data-testid="Tweet-User-Avatar"]').forEach(abortDecorationListeners);

    el.querySelectorAll(`.${SHIELD_BADGE_CLASS}`).forEach((b) => b.remove());
    el.querySelectorAll(`.${SHIELD_TOOLTIP_CLASS}`).forEach((t) => t.remove());
  });
  document.getElementById(SHIELD_BANNER_ID)?.remove();
  clearLocalCheckCache();
}
