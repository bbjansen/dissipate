/**
 * Profile-page banner writer — inject / remove the full-width warning bar.
 */

import { SHIELD_BANNER_ID } from './overlay-renderer.constants';
import { severityColor } from './overlay-renderer.severity';
import type { FlaggedAccountCacheEntry } from './types';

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
