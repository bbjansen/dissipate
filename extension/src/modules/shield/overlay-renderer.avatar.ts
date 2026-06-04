/**
 * Avatar-ring + warning-badge + hover-tooltip writers for a flagged account.
 *
 * Pure DOM helpers — no state beyond an internal WeakMap that lets
 * `removeAllOverlays` abort the per-element event listeners we registered.
 */

import { SHIELD_BADGE_CLASS, SHIELD_TOOLTIP_CLASS } from './overlay-renderer.constants';
import { isAlwaysVisible, severityColor } from './overlay-renderer.severity';
import type { FlaggedAccountCacheEntry } from './types';

/** WeakMap so garbage collection removes entries when elements are removed. */
const elementControllers = new WeakMap<Element, AbortController>();

/** Get the abort controller for a container, used by removeAllOverlays. */
export function getController(container: Element): AbortController | undefined {
  return elementControllers.get(container);
}

/** Forget the abort controller for a container after aborting it. */
export function disposeController(container: Element): void {
  elementControllers.delete(container);
}

export function applyAvatarRing(avatarEl: HTMLElement, entry: FlaggedAccountCacheEntry): void {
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
    appendWarningBadge(container, color);
  }

  addTooltip(container, entry, ac.signal);
}

function appendWarningBadge(container: HTMLElement, color: string): void {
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
