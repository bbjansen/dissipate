/* eslint-disable max-lines -- TODO: extension file split deferred from D2b. ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
/**
 * FeedOverlayUI injects bot-score badges, coordination-alert banners, and
 * a one-time tier-upgrade prompt onto observed feed items.
 *
 * All injected DOM is encapsulated inside a Shadow DOM root for style isolation
 * from the host platform's CSS. The WeakMap ensures garbage collection of
 * containers when host elements are removed from the DOM.
 */

import { upgradeDismissedStore } from '../../storage/kv/namespaces/runtime-flags.kv';

export interface CoordinationAlert {
  alert_type: 'co_timing' | 'co_url' | 'text_hash_collision';
  platform_post_id_hash: string;
  involved_authors: string[];
  signal_strength: number;
  detected_at: string;
}

export interface OverlayData {
  botScore: number | null;
  coordinationAlert: CoordinationAlert | null;
  showTierUpgradePrompt: boolean;
}

const OVERLAY_STYLES = `
  :host { display: block; position: relative; z-index: 100; font-family: system-ui, -apple-system, sans-serif; }
  .dissipate-bot-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 11px;
    cursor: help;
    padding: 2px 6px;
    border-radius: 4px;
    line-height: 1.4;
  }
  .dissipate-bot-badge.high { background: rgba(239, 68, 68, 0.12); color: #ef4444; }
  .dissipate-bot-badge.moderate { background: rgba(245, 158, 11, 0.12); color: #f59e0b; }
  .dissipate-bot-badge.hidden { display: none; }
  .dissipate-coord-alert {
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(245, 158, 11, 0.08);
    border-left: 2px solid #f59e0b;
    color: #d97706;
    border-radius: 0 4px 4px 0;
    padding: 4px 8px;
    font-size: 11px;
    margin-top: 3px;
    line-height: 1.4;
  }
  .dissipate-coord-alert .signal-bar {
    display: inline-flex;
    gap: 1px;
    align-items: flex-end;
    flex-shrink: 0;
  }
  .dissipate-coord-alert .signal-bar span {
    display: inline-block;
    width: 2px;
    background: #f59e0b;
    border-radius: 1px;
  }
  .dissipate-coord-alert .signal-bar span.dim { opacity: 0.25; }
  .dissipate-upgrade-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(59, 130, 246, 0.08);
    border-left: 2px solid #3b82f6;
    color: #60a5fa;
    border-radius: 0 4px 4px 0;
    padding: 4px 8px;
    font-size: 11px;
    margin-top: 3px;
    line-height: 1.4;
  }
  .dissipate-upgrade-banner .upgrade-text { cursor: pointer; }
  .dissipate-upgrade-banner .upgrade-text:hover { color: #93bbfd; }
  .dissipate-upgrade-banner .dismiss-btn {
    background: none;
    border: none;
    color: #3b82f6;
    cursor: pointer;
    font-size: 14px;
    padding: 0 2px;
    line-height: 1;
    opacity: 0.6;
  }
  .dissipate-upgrade-banner .dismiss-btn:hover { opacity: 1; }
`;

// Track whether user dismissed the upgrade prompt this session
let upgradePromptDismissed = false;
// Only show the prompt on the first qualifying post, not every single one
let upgradePromptShown = false;

export class FeedOverlayUI {
  private readonly BADGE_CLASS = 'dissipate-bot-badge';
  private readonly ALERT_CLASS = 'dissipate-coord-alert';
  private readonly injectedElements = new WeakMap<
    Element,
    { container: HTMLElement; shadow: ShadowRoot }
  >();

  constructor() {
    // Check persisted dismissal on startup via the typed KV namespace
    upgradeDismissedStore
      .get()
      .then((dismissed) => {
        if (dismissed === true) {
          upgradePromptDismissed = true;
        }
      })
      .catch(() => {
        // Best-effort read — default to not dismissed
      });
  }

  /** Attaches or updates the overlay for a given feed item element. */
  render(feedItem: Element, data: OverlayData): void {
    let entry = this.injectedElements.get(feedItem);
    if (!entry) {
      const container = document.createElement('div');
      container.setAttribute('data-dissipate', 'true');
      const shadow = container.attachShadow({ mode: 'closed' });

      const style = document.createElement('style');
      style.textContent = OVERLAY_STYLES;
      shadow.appendChild(style);

      feedItem.insertAdjacentElement('afterbegin', container);
      entry = { container, shadow };
      this.injectedElements.set(feedItem, entry);
    }

    const shadow = entry.shadow;
    this.renderBotBadge(shadow, data.botScore);
    this.renderCoordinationAlert(shadow, data.coordinationAlert);
    if (data.showTierUpgradePrompt && !upgradePromptDismissed && !upgradePromptShown) {
      this.renderTierUpgradeBanner(shadow);
      upgradePromptShown = true;
    } else {
      this.removeTierUpgradeBanner(shadow);
    }
  }

  /** Remove the overlay from a feed item. */
  clear(feedItem: Element): void {
    const entry = this.injectedElements.get(feedItem);
    if (entry) {
      entry.container.remove();
      this.injectedElements.delete(feedItem);
    }
  }

  // ── Legacy compat: direct badge set (used by existing pipeline code) ──────

  setBotScore(element: Element, _postIdHash: string, botScore: number): void {
    this.render(element, {
      botScore,
      coordinationAlert: null,
      showTierUpgradePrompt: false,
    });
  }

  setCoActionAlert(element: Element, _postIdHash: string, isCoAction: boolean): void {
    if (!isCoAction) return;
    this.render(element, {
      botScore: null,
      coordinationAlert: {
        alert_type: 'co_timing',
        platform_post_id_hash: '',
        involved_authors: [],
        signal_strength: 0,
        detected_at: new Date().toISOString(),
      },
      showTierUpgradePrompt: false,
    });
  }

  clearBadge(element: Element): void {
    this.clear(element);
  }

  // ── Private renderers ─────────────────────────────────────────────────────

  private renderBotBadge(shadow: ShadowRoot, score: number | null): void {
    let badge = shadow.querySelector(`.${this.BADGE_CLASS}`) as HTMLElement | null;
    if (!badge) {
      badge = document.createElement('div');
      badge.className = this.BADGE_CLASS;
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

  private renderCoordinationAlert(shadow: ShadowRoot, alert: CoordinationAlert | null): void {
    const existing = shadow.querySelector(`.${this.ALERT_CLASS}`) as HTMLElement | null;

    if (!alert) {
      if (existing) existing.remove();
      return;
    }

    let alertEl = existing;
    if (!alertEl) {
      alertEl = document.createElement('div');
      alertEl.className = this.ALERT_CLASS;
      shadow.appendChild(alertEl);
    }

    // Clear and rebuild content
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
    label.textContent = this.alertLabel(alert);
    alertEl.appendChild(label);
  }

  private renderTierUpgradeBanner(shadow: ShadowRoot): void {
    if (shadow.querySelector('.dissipate-upgrade-banner')) return;

    const banner = document.createElement('div');
    banner.className = 'dissipate-upgrade-banner';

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
    dismiss.textContent = '\u00d7';
    dismiss.title = 'Dismiss';
    dismiss.addEventListener('click', (e) => {
      e.stopPropagation();
      upgradePromptDismissed = true;
      banner.remove();
      upgradeDismissedStore.set(true).catch(() => {
        // Best-effort persist
      });
    });

    banner.appendChild(text);
    banner.appendChild(dismiss);
    shadow.appendChild(banner);
  }

  private removeTierUpgradeBanner(shadow: ShadowRoot): void {
    shadow.querySelector('.dissipate-upgrade-banner')?.remove();
  }

  private alertLabel(alert: CoordinationAlert): string {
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
}
