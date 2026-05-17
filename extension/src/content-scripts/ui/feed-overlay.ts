/**
 * FeedOverlay injects bot risk badges onto observed post elements.
 *
 * Uses data-dissipate-badge attribute to prevent duplicates.
 * All styling is inline — no external CSS dependency.
 * Appended to the article element directly (Shadow DOM is Plan B).
 */
export class FeedOverlay {
  setBotScore(element: Element, postIdHash: string, botScore: number): void {
    const pct = Math.round(botScore * 100);
    const existing = element.querySelector<HTMLElement>('[data-dissipate-badge]');
    if (existing) {
      existing.textContent = `bot risk: ${pct}%`;
      return;
    }
    element.appendChild(this.createBadge(postIdHash, pct));
  }

  setCoActionAlert(element: Element, postIdHash: string, isCoAction: boolean): void {
    const existing = element.querySelector<HTMLElement>('[data-dissipate-badge]');
    if (existing) {
      existing.setAttribute('data-co-action', String(isCoAction));
      return;
    }
    const badge = this.createBadge(postIdHash, null);
    badge.setAttribute('data-co-action', String(isCoAction));
    element.appendChild(badge);
  }

  clearBadge(element: Element): void {
    element.querySelector('[data-dissipate-badge]')?.remove();
  }

  private createBadge(postIdHash: string, pct: number | null): HTMLElement {
    const badge = document.createElement('div');
    badge.setAttribute('data-dissipate-badge', postIdHash);
    badge.textContent = pct !== null ? `bot risk: ${pct}%` : 'dissipate';
    Object.assign(badge.style, {
      position: 'absolute',
      top: '4px',
      right: '4px',
      padding: '2px 6px',
      borderRadius: '4px',
      fontSize: '11px',
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '600',
      background: pct !== null && pct >= 70 ? '#dc2626' : '#2563eb',
      color: '#ffffff',
      zIndex: '9999',
      pointerEvents: 'none',
    });
    return badge;
  }
}
