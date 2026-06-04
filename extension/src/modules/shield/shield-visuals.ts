/// <reference types="chrome"/>

import type { FlaggedAccountCacheEntry, ShieldSeverity } from '../../shared/types/shield.types';

import { SHIELD_BADGE_CLASS, SHIELD_BANNER_ID, SHIELD_TOOLTIP_CLASS } from './init.constants';

const elementAbortControllers = new WeakMap<Element, AbortController>();

export function severityColor(severity: ShieldSeverity): string {
  switch (severity) {
    case 'critical':
    case 'high':
      return '#dc2626';
    case 'medium':
      return '#d97706';
    case 'low':
      return '#6b7280';
  }
}

function isAlwaysVisible(severity: ShieldSeverity): boolean {
  return severity === 'critical' || severity === 'high';
}

function addTooltip(
  targetEl: HTMLElement,
  entry: FlaggedAccountCacheEntry,
  signal: AbortSignal
): void {
  let tooltipEl: HTMLElement | null = null;

  targetEl.addEventListener(
    'mouseenter',
    () => {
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

      tooltipEl.style.borderLeft = `3px solid ${severityColor(entry.s)}`;

      if (!targetEl.style.position || targetEl.style.position === 'static') {
        targetEl.style.position = 'relative';
      }
      targetEl.appendChild(tooltipEl);
    },
    { signal }
  );

  targetEl.addEventListener(
    'mouseleave',
    () => {
      if (tooltipEl) {
        tooltipEl.remove();
        tooltipEl = null;
      }
    },
    { signal }
  );
}

function buildBadge(color: string): HTMLDivElement {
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
  return badge;
}

export function applyAvatarRing(avatarEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
  const color = severityColor(entry.s);
  const alwaysShow = isAlwaysVisible(entry.s);

  const container =
    (avatarEl.closest('[data-testid="Tweet-User-Avatar"]') as HTMLElement) ??
    avatarEl.parentElement;
  if (!container) return;

  const ac = new AbortController();
  elementAbortControllers.set(container, ac);

  container.style.outline = `3px solid ${color}`;
  container.style.outlineOffset = '2px';
  container.style.borderRadius = '50%';

  if (!alwaysShow) {
    container.style.outline = 'none';
    container.addEventListener(
      'mouseenter',
      () => {
        container.style.outline = `3px solid ${color}`;
      },
      { signal: ac.signal }
    );
    container.addEventListener(
      'mouseleave',
      () => {
        container.style.outline = 'none';
      },
      { signal: ac.signal }
    );
  }

  if (alwaysShow && !container.querySelector(`.${SHIELD_BADGE_CLASS}`)) {
    if (!container.style.position || container.style.position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(buildBadge(color));
  }

  addTooltip(container, entry, ac.signal);
}

export function injectProfileBanner(entry: FlaggedAccountCacheEntry): void {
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
  icon.textContent = '⚠';
  icon.style.fontSize = '16px';
  icon.style.color = color;
  banner.appendChild(icon);

  const text = document.createElement('span');
  const parts = ['Shield Alert: This account is flagged'];
  if (entry.a > 0) parts.push(`automation: ${(entry.a * 100).toFixed(0)}%`);
  if (entry.c > 0) parts.push(`coordination: ${(entry.c * 100).toFixed(0)}%`);
  text.textContent = parts.join(' — ');
  text.style.color = '#d1d5db';
  banner.appendChild(text);

  const primaryColumn = document.querySelector('div[data-testid="primaryColumn"]');
  if (primaryColumn) {
    primaryColumn.insertBefore(banner, primaryColumn.firstChild);
  }
}

export function abortDecorationListeners(container: Element): void {
  const ac = elementAbortControllers.get(container);
  if (ac) {
    ac.abort();
    elementAbortControllers.delete(container);
  }
}
