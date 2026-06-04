/**
 * FeedOverlayUI injects bot-score badges, coordination-alert banners, and
 * a one-time tier-upgrade prompt onto observed feed items.
 *
 * All injected DOM is encapsulated inside a Shadow DOM root for style isolation
 * from the host platform's CSS. The WeakMap ensures garbage collection of
 * containers when host elements are removed from the DOM.
 *
 * Decomposition:
 *   - feed-overlay.types     — public OverlayData / CoordinationAlert
 *   - feed-overlay.styles    — shadow-DOM stylesheet + class-name tokens
 *   - feed-overlay.renderers — pure DOM writers for each surface
 *   - feed-overlay (this)    — class shell + session-scoped dismissal state
 */

import { upgradeDismissedStore } from '../../storage/kv/namespaces/runtime-flags.kv';

import {
  removeTierUpgradeBanner,
  renderBotBadge,
  renderCoordinationAlert,
  renderTierUpgradeBanner,
} from './feed-overlay.renderers';
import { OVERLAY_STYLES } from './feed-overlay.styles';
import type { OverlayData } from './feed-overlay.types';

export type { CoordinationAlert, OverlayData } from './feed-overlay.types';

// Track whether user dismissed the upgrade prompt this session
let upgradePromptDismissed = false;
// Only show the prompt on the first qualifying post, not every single one
let upgradePromptShown = false;

export class FeedOverlayUI {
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
    const shadow = this.ensureShadow(feedItem);
    renderBotBadge(shadow, data.botScore);
    renderCoordinationAlert(shadow, data.coordinationAlert);
    if (data.showTierUpgradePrompt && !upgradePromptDismissed && !upgradePromptShown) {
      renderTierUpgradeBanner(shadow, () => {
        upgradePromptDismissed = true;
      });
      upgradePromptShown = true;
    } else {
      removeTierUpgradeBanner(shadow);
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

  // ── Shadow-DOM scaffolding ────────────────────────────────────────────────

  private ensureShadow(feedItem: Element): ShadowRoot {
    const existing = this.injectedElements.get(feedItem);
    if (existing) return existing.shadow;

    const container = document.createElement('div');
    container.setAttribute('data-dissipate', 'true');
    const shadow = container.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = OVERLAY_STYLES;
    shadow.appendChild(style);

    feedItem.insertAdjacentElement('afterbegin', container);
    this.injectedElements.set(feedItem, { container, shadow });
    return shadow;
  }
}
