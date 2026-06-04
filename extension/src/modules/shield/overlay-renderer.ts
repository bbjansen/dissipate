/* eslint-disable max-lines -- TODO: extension file split deferred from D2b. ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
/**
 * Overlay renderer — pure DOM writes for the Shield overlay system.
 *
 * Applies visual indicators to tweet article elements based on a resolved
 * ShieldDecision. Contains zero state and zero networking; it is a pure
 * render function.
 *
 * Supported visual treatments:
 *  - Avatar ring (colored outline around the user avatar)
 *  - Warning badge (small red dot above the avatar for high/critical)
 *  - Hover tooltip (inline severity + score summary)
 *  - Profile banner (full-width warning bar injected at top of profile pages)
 *
 * Ported from the visual-indicator section of content-scripts/shield-overlay.ts.
 */

import type { ShieldDecision, ShieldSeverity } from './types';
import type { FlaggedAccountCacheEntry } from './types';

const SHIELD_ATTR = 'data-dissipate-shield';
const SHIELD_TOOLTIP_CLASS = '__dissipate_shield_tooltip';
const SHIELD_BANNER_ID = '__dissipate_shield_banner';
const SHIELD_BADGE_CLASS = '__dissipate_shield_badge';

/** WeakMap so garbage collection removes entries when elements are removed. */
const elementControllers = new WeakMap<Element, AbortController>();

// ── Severity helpers ───────────────────────────────────────────────────────

const SEVERITY_ORDER: Record<ShieldSeverity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export function severityOrder(severity: ShieldSeverity): number {
  return SEVERITY_ORDER[severity];
}

function severityColor(severity: ShieldSeverity): string {
  switch (severity) {
    case 'critical':
    case 'high':
      return '#dc2626'; // red-600
    case 'medium':
      return '#d97706'; // amber-600
    case 'low':
      return '#6b7280'; // gray-500
  }
}

function isAlwaysVisible(severity: ShieldSeverity): boolean {
  return severity === 'critical' || severity === 'high';
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Apply the shield visual decision to a tweet article node.
 *
 * - If `decision.flagged` is false, this is a no-op.
 * - Otherwise applies avatar ring + optional badge + tooltip.
 *
 * Idempotent: marks the element with `data-dissipate-shield` so repeated
 * calls from the observer do not double-decorate.
 */
export function applyDecision(node: Element, decision: ShieldDecision): void {
  if (!decision.flagged || !decision.entry) return;
  if (node.hasAttribute(SHIELD_ATTR)) return;

  node.setAttribute(SHIELD_ATTR, 'checked');

  const avatarEl =
    (node.querySelector('[data-testid="Tweet-User-Avatar"]') as HTMLElement | null) ??
    (node.querySelector('img[src*="profile_images"]')?.parentElement as HTMLElement | null);

  if (avatarEl) {
    applyAvatarRing(avatarEl, decision.entry);
  }
}

/**
 * Remove all shield decorations from the entire document.
 * Called when the overlay is toggled off or settings change.
 */
export function removeAllOverlays(): void {
  document.querySelectorAll(`[${SHIELD_ATTR}]`).forEach((el) => {
    el.removeAttribute(SHIELD_ATTR);

    el.querySelectorAll('[data-testid="Tweet-User-Avatar"]').forEach((container) => {
      const ac = elementControllers.get(container);
      if (ac) {
        ac.abort();
        elementControllers.delete(container);
      }
    });

    el.querySelectorAll(`.${SHIELD_BADGE_CLASS}`).forEach((b) => b.remove());
    el.querySelectorAll(`.${SHIELD_TOOLTIP_CLASS}`).forEach((t) => t.remove());
  });

  document.getElementById(SHIELD_BANNER_ID)?.remove();
}

/**
 * Inject a warning banner at the top of a profile page.
 * Idempotent — skips injection if a banner is already present.
 */
export function applyProfileBanner(entry: FlaggedAccountCacheEntry): void {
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

/**
 * Remove the profile banner if present.
 */
export function removeProfileBanner(): void {
  document.getElementById(SHIELD_BANNER_ID)?.remove();
}

// ── DOM write helpers ──────────────────────────────────────────────────────

function applyAvatarRing(avatarEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
  const color = severityColor(entry.s);
  const alwaysShow = isAlwaysVisible(entry.s);

  const container =
    (avatarEl.closest('[data-testid="Tweet-User-Avatar"]') as HTMLElement) ??
    avatarEl.parentElement;
  if (!container) return;

  const ac = new AbortController();
  elementControllers.set(container, ac);

  container.style.outlineOffset = '2px';
  container.style.borderRadius = '50%';

  if (alwaysShow) {
    container.style.outline = `3px solid ${color}`;
  } else {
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
    if (!container.style.position || container.style.position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(badge);
  }

  addTooltip(container, entry, ac.signal);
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
      if (entry.cam.length > 0) lines.push(`Campaigns: ${entry.cam.length}`);
      if (entry.r) lines.push(entry.r);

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
        borderLeft: `3px solid ${severityColor(entry.s)}`,
      });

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
