/**
 * FeedOverlayUI injects bot-score badges, coordination-alert banners, and
 * tier-upgrade prompts onto observed feed items.
 *
 * All injected DOM is encapsulated inside a Shadow DOM root for style isolation
 * from the host platform's CSS. The WeakMap ensures garbage collection of
 * containers when host elements are removed from the DOM.
 */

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
    font-size: 12px;
    cursor: help;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.04);
    line-height: 1.4;
  }
  .dissipate-bot-badge.high { background: rgba(229, 62, 62, 0.1); color: #e53e3e; }
  .dissipate-bot-badge.moderate { background: rgba(214, 158, 46, 0.1); color: #d69e2e; }
  .dissipate-bot-badge.hidden { display: none; }
  .dissipate-coord-alert {
    background: #fff3cd;
    color: #856404;
    border-radius: 4px;
    padding: 4px 8px;
    font-size: 11px;
    margin-top: 2px;
    line-height: 1.4;
  }
  .dissipate-upgrade-prompt {
    background: #e8f4fd;
    color: #1a5276;
    border-radius: 4px;
    padding: 4px 8px;
    font-size: 11px;
    cursor: pointer;
    margin-top: 2px;
    line-height: 1.4;
  }
  .dissipate-upgrade-prompt:hover { background: #cce5ff; }
`;

export class FeedOverlayUI {
  private readonly BADGE_CLASS = 'dissipate-bot-badge';
  private readonly ALERT_CLASS = 'dissipate-coord-alert';
  private readonly injectedElements = new WeakMap<Element, { container: HTMLElement; shadow: ShadowRoot }>();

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
    if (data.showTierUpgradePrompt) {
      this.renderTierUpgradePrompt(shadow);
    } else {
      this.removeTierUpgradePrompt(shadow);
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

  setBotScore(element: Element, postIdHash: string, botScore: number): void {
    this.render(element, {
      botScore,
      coordinationAlert: null,
      showTierUpgradePrompt: false,
    });
  }

  setCoActionAlert(element: Element, postIdHash: string, isCoAction: boolean): void {
    if (!isCoAction) return;
    this.render(element, {
      botScore: null,
      coordinationAlert: {
        alert_type: 'co_timing',
        platform_post_id_hash: postIdHash,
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

    // Remove previous severity classes
    badge.classList.remove('high', 'moderate', 'hidden');

    if (score === null) {
      badge.classList.add('hidden');
      badge.title = 'Dissipate: Not yet scored';
      badge.textContent = '';
    } else if (score >= 0.7) {
      badge.classList.add('high');
      badge.textContent = `\u{1F916} ${(score * 100).toFixed(0)}%`;
      badge.title = `Dissipate: High bot probability (${(score * 100).toFixed(0)}%)`;
    } else if (score >= 0.4) {
      badge.classList.add('moderate');
      badge.textContent = `\u26A0 ${(score * 100).toFixed(0)}%`;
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
    alertEl.textContent = this.alertLabel(alert);
  }

  private renderTierUpgradePrompt(shadow: ShadowRoot): void {
    if (shadow.querySelector('.dissipate-upgrade-prompt')) return;
    const prompt = document.createElement('div');
    prompt.className = 'dissipate-upgrade-prompt';
    prompt.textContent = 'Global campaign data available \u2014 sync to see active campaigns';
    prompt.addEventListener('click', () => {
      try {
        chrome.runtime.sendMessage({ type: 'OPEN_TIER_UPGRADE' });
      } catch {
        // Content script context — chrome.runtime may not be available
      }
    });
    shadow.appendChild(prompt);
  }

  private removeTierUpgradePrompt(shadow: ShadowRoot): void {
    shadow.querySelector('.dissipate-upgrade-prompt')?.remove();
  }

  private alertLabel(alert: CoordinationAlert): string {
    switch (alert.alert_type) {
      case 'co_timing':
        return `Coordinated: ${alert.involved_authors.length} accounts posted within 30s`;
      case 'co_url':
        return `Coordinated: URL shared by ${alert.involved_authors.length} accounts within 1h`;
      case 'text_hash_collision':
        return `Coordinated: Identical text from ${alert.involved_authors.length} accounts`;
    }
  }
}
