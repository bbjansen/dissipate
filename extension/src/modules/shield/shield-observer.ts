/// <reference types="chrome"/>

import type { ShieldSeverity } from '../../shared/types/shield.types';

import { LOG_PREFIX, SHIELD_BANNER_ID } from './init.constants';
import { processProfilePage, scanVisibleArticles } from './shield-dom-scanner';

let shieldObserver: MutationObserver | null = null;
let titleObserver: MutationObserver | null = null;
let pendingLookupTimer: ReturnType<typeof setTimeout> | null = null;
let lastNavigatedPath = window.location.pathname;

interface ObserverContext {
  isEnabled: () => boolean;
  getMinSeverity: () => ShieldSeverity;
}

let ctx: ObserverContext | null = null;

function popstateHandler(): void {
  const currentPath = window.location.pathname;
  if (currentPath !== lastNavigatedPath) {
    lastNavigatedPath = currentPath;
    onNavigate();
  }
}

function onNavigate(): void {
  const oldBanner = document.getElementById(SHIELD_BANNER_ID);
  if (oldBanner) oldBanner.remove();
  if (ctx) processProfilePage(ctx.getMinSeverity());
}

export function startObserver(context: ObserverContext): void {
  ctx = context;
  if (!context.isEnabled()) return;

  const feedSelector = 'div[data-testid="primaryColumn"] section[role="region"]';
  const feedEl = document.querySelector(feedSelector);

  if (!feedEl) {
    requestIdleCallback(() => startObserver(context), { timeout: 3000 });
    return;
  }

  shieldObserver = new MutationObserver((mutations) => {
    if (!context.isEnabled()) return;
    let hasNewArticles = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (
          node.matches('article[data-testid="tweet"]') ||
          node.querySelector('article[data-testid="tweet"]')
        ) {
          hasNewArticles = true;
          break;
        }
      }
      if (hasNewArticles) break;
    }

    if (hasNewArticles) {
      if (pendingLookupTimer) clearTimeout(pendingLookupTimer);
      pendingLookupTimer = setTimeout(() => {
        scanVisibleArticles(context.getMinSeverity());
      }, 150);
    }
  });

  shieldObserver.observe(feedEl, { childList: true, subtree: true });
  console.log(LOG_PREFIX, 'MutationObserver started on feed');

  scanVisibleArticles(context.getMinSeverity());
}

export function stopObserver(): void {
  if (shieldObserver) {
    shieldObserver.disconnect();
    shieldObserver = null;
    console.log(LOG_PREFIX, 'MutationObserver stopped');
  }
  if (titleObserver) {
    titleObserver.disconnect();
    titleObserver = null;
    console.log(LOG_PREFIX, 'Title observer disconnected');
  }
  window.removeEventListener('popstate', popstateHandler);
  if (pendingLookupTimer) {
    clearTimeout(pendingLookupTimer);
    pendingLookupTimer = null;
  }
}

export function watchNavigation(): void {
  lastNavigatedPath = window.location.pathname;

  const titleEl = document.querySelector('title');
  if (titleEl) {
    titleObserver = new MutationObserver(() => {
      const currentPath = window.location.pathname;
      if (currentPath !== lastNavigatedPath) {
        lastNavigatedPath = currentPath;
        onNavigate();
      }
    });
    titleObserver.observe(titleEl, { childList: true });
  }

  window.addEventListener('popstate', popstateHandler);
}
