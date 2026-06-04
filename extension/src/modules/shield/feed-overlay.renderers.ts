/**
 * Pure DOM renderers for the feed overlay surfaces.
 *
 * Each function takes a shadow root and the data needed to produce the markup.
 * No shared state — the orchestrator class owns the persistent dismissal flags.
 */

import { upgradeDismissedStore } from '../../storage/kv/namespaces/runtime-flags.kv';

import { ALERT_CLASS, BADGE_CLASS, UPGRADE_BANNER_CLASS } from './feed-overlay.styles';
import type { CoordinationAlert } from './feed-overlay.types';

export function renderBotBadge(shadow: ShadowRoot, score: number | null): void {
  let badge = shadow.querySelector(`.${BADGE_CLASS}`) as HTMLElement | null;
  if (!badge) {
    badge = document.createElement('div');
    badge.className = BADGE_CLASS;
    shadow.appendChild(badge);
  }

  badge.classList.remove('high', 'moderate', 'hidden');

  if (score === null) {
    badge.classList.add('hidden');
    badge.title = '';
    badge.textContent = '';
  } else if (score >= 0.7) {
    badge.classList.add('high');
    badge.textContent = `${(score * 100).toFixed(0)}% bot`;
    badge.title = `Dissipate: High bot probability (${(score * 100).toFixed(0)}%)`;
  } else if (score >= 0.4) {
    badge.classList.add('moderate');
    badge.textContent = `${(score * 100).toFixed(0)}% bot`;
    badge.title = `Dissipate: Moderate bot probability (${(score * 100).toFixed(0)}%)`;
  } else {
    badge.classList.add('hidden');
    badge.title = '';
    badge.textContent = '';
  }
}

export function renderCoordinationAlert(shadow: ShadowRoot, alert: CoordinationAlert | null): void {
  const existing = shadow.querySelector(`.${ALERT_CLASS}`) as HTMLElement | null;

  if (!alert) {
    if (existing) existing.remove();
    return;
  }

  let alertEl = existing;
  if (!alertEl) {
    alertEl = document.createElement('div');
    alertEl.className = ALERT_CLASS;
    shadow.appendChild(alertEl);
  }

  alertEl.textContent = '';

  // Signal strength indicator (3 bars)
  const signalBar = document.createElement('span');
  signalBar.className = 'signal-bar';
  const strength = Math.min(3, Math.max(1, Math.ceil(alert.signal_strength)));
  for (let i = 1; i <= 3; i++) {
    const bar = document.createElement('span');
    bar.style.height = `${4 + i * 3}px`;
    if (i > strength) bar.classList.add('dim');
    signalBar.appendChild(bar);
  }
  alertEl.appendChild(signalBar);

  const label = document.createElement('span');
  label.textContent = alertLabel(alert);
  alertEl.appendChild(label);
}

export function renderTierUpgradeBanner(shadow: ShadowRoot, onDismiss: () => void): void {
  if (shadow.querySelector(`.${UPGRADE_BANNER_CLASS}`)) return;

  const banner = document.createElement('div');
  banner.className = UPGRADE_BANNER_CLASS;

  const text = document.createElement('span');
  text.className = 'upgrade-text';
  text.textContent = 'Enable Connected mode for live campaign alerts';
  text.addEventListener('click', () => {
    try {
      chrome.runtime.sendMessage({ type: 'OPEN_TIER_UPGRADE' });
    } catch {
      // Content script context
    }
  });

  const dismiss = document.createElement('button');
  dismiss.className = 'dismiss-btn';
  dismiss.textContent = '×';
  dismiss.title = 'Dismiss';
  dismiss.addEventListener('click', (e) => {
    e.stopPropagation();
    banner.remove();
    onDismiss();
    upgradeDismissedStore.set(true).catch(() => {
      // Best-effort persist
    });
  });

  banner.appendChild(text);
  banner.appendChild(dismiss);
  shadow.appendChild(banner);
}

export function removeTierUpgradeBanner(shadow: ShadowRoot): void {
  shadow.querySelector(`.${UPGRADE_BANNER_CLASS}`)?.remove();
}

function alertLabel(alert: CoordinationAlert): string {
  const count = alert.involved_authors.length;
  switch (alert.alert_type) {
    case 'co_timing':
      return count > 0 ? `${count} accounts posted within 30s` : 'Coordinated timing detected';
    case 'co_url':
      return count > 0
        ? `URL shared by ${count} accounts within 1h`
        : 'Coordinated URL sharing detected';
    case 'text_hash_collision':
      return count > 0
        ? `Identical text from ${count} accounts`
        : 'Identical text detected across accounts';
  }
}
