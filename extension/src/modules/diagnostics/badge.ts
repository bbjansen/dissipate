/// <reference types="chrome"/>

/**
 * Extension action badge management.
 *
 * This module centralises all chrome.action badge mutations so the rest of the
 * codebase never calls chrome.action directly. It is a pure function wrapper —
 * no module-level state is maintained here.
 */

import type { BadgeState } from './types';

const BADGE_COLOR_ALERT = '#f59e0b';
const BADGE_COLOR_DEFAULT = '#f59e0b';

/**
 * Derive a BadgeState value object from a raw alert count.
 *
 * @param count - Combined number of local + backend alerts.
 * @returns BadgeState with the count and colour to apply.
 */
export function buildBadgeState(count: number): BadgeState {
  return {
    count,
    color: count > 0 ? BADGE_COLOR_ALERT : BADGE_COLOR_DEFAULT,
  };
}

/**
 * Format a raw alert count into the text label shown on the badge.
 *
 * Returns an empty string when `count` is 0 (clears the badge).
 * Caps at "99+" for counts above 99.
 *
 * @param count - Alert count (must be >= 0).
 */
export function formatBadgeText(count: number): string {
  if (count <= 0) return '';
  if (count > 99) return '99+';
  return String(count);
}

/**
 * Apply a BadgeState to the extension action icon.
 *
 * Safe to call in any extension context — errors from the badge API (which is
 * not available in every context) are swallowed so callers do not need to
 * guard.
 *
 * @param state - The badge state to apply.
 */
export function applyBadgeState(state: BadgeState): void {
  try {
    const text = formatBadgeText(state.count);
    chrome.action.setBadgeText({ text });
    if (text.length > 0) {
      chrome.action.setBadgeBackgroundColor({ color: state.color });
    }
  } catch {
    // Badge API may not be available in all extension contexts.
  }
}

/**
 * Update the extension badge from a raw alert count.
 *
 * Convenience wrapper that computes the BadgeState and applies it in one call.
 *
 * @param count - Combined alert count (local + backend).
 */
export function updateBadge(count: number): void {
  applyBadgeState(buildBadgeState(count));
}
