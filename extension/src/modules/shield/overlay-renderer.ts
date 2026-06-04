/**
 * Overlay renderer — pure DOM writes for the Shield overlay system.
 *
 * Applies visual indicators to tweet article elements based on a resolved
 * ShieldDecision. Contains zero state and zero networking; it is a pure
 * render function.
 *
 * Decomposition:
 *   - overlay-renderer.constants      — shared attribute / class identifiers
 *   - overlay-renderer.severity       — severity → weight / colour tables
 *   - overlay-renderer.avatar         — avatar ring + warning badge + tooltip
 *   - overlay-renderer.profile-banner — profile-page banner inject / remove
 *   - overlay-renderer (this)         — public entry points + cleanup sweep
 */

import { applyAvatarRing, disposeController, getController } from './overlay-renderer.avatar';
import {
  SHIELD_ATTR,
  SHIELD_BADGE_CLASS,
  SHIELD_BANNER_ID,
  SHIELD_TOOLTIP_CLASS,
} from './overlay-renderer.constants';
import type { ShieldDecision } from './types';

export { severityOrder } from './overlay-renderer.severity';
export { applyProfileBanner, removeProfileBanner } from './overlay-renderer.profile-banner';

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
      const ac = getController(container);
      if (ac) {
        ac.abort();
        disposeController(container);
      }
    });

    el.querySelectorAll(`.${SHIELD_BADGE_CLASS}`).forEach((b) => b.remove());
    el.querySelectorAll(`.${SHIELD_TOOLTIP_CLASS}`).forEach((t) => t.remove());
  });

  document.getElementById(SHIELD_BANNER_ID)?.remove();
}
