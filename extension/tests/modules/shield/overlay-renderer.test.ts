import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import {
  applyDecision,
  applyProfileBanner,
  removeAllOverlays,
  removeProfileBanner,
  severityOrder,
} from '../../../src/modules/shield/overlay-renderer';
import type { ShieldDecision } from '../../../src/modules/shield/types';
import type { FlaggedAccountCacheEntry } from '../../../src/modules/shield/types';

// ── Test helpers ───────────────────────────────────────────────────────────

function makeDecision(
  flagged: boolean,
  entry: FlaggedAccountCacheEntry | null = null,
): ShieldDecision {
  return { flagged, entry };
}

function makeEntry(severity: FlaggedAccountCacheEntry['s']): FlaggedAccountCacheEntry {
  return { s: severity, a: 0.75, c: 0.5, r: 'test reason', cam: ['camp-1'] };
}

function makeTweetArticle(): HTMLElement {
  const article = document.createElement('article');
  article.setAttribute('data-testid', 'tweet');

  const avatarContainer = document.createElement('div');
  avatarContainer.setAttribute('data-testid', 'Tweet-User-Avatar');
  article.appendChild(avatarContainer);

  return article;
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('overlay-renderer', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    removeAllOverlays();
    document.body.innerHTML = '';
  });

  // ── severityOrder ───────────────────────────────────────────────────────

  describe('severityOrder', () => {
    it('returns 0 for low, increasing through critical', () => {
      expect(severityOrder('low')).toBe(0);
      expect(severityOrder('medium')).toBe(1);
      expect(severityOrder('high')).toBe(2);
      expect(severityOrder('critical')).toBe(3);
    });
  });

  // ── applyDecision ───────────────────────────────────────────────────────

  describe('applyDecision', () => {
    it('is a no-op when flagged is false', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(false));

      expect(article.hasAttribute('data-dissipate-shield')).toBe(false);
    });

    it('is a no-op when entry is null', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, null));

      expect(article.hasAttribute('data-dissipate-shield')).toBe(false);
    });

    it('marks the article with data-dissipate-shield on a flagged entry', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('high')));

      expect(article.getAttribute('data-dissipate-shield')).toBe('checked');
    });

    it('is idempotent — does not double-decorate', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);
      const entry = makeEntry('high');

      applyDecision(article, makeDecision(true, entry));
      applyDecision(article, makeDecision(true, entry));

      // Only one badge should be injected
      const badges = article.querySelectorAll('.__dissipate_shield_badge');
      expect(badges.length).toBeLessThanOrEqual(1);
    });

    it('injects a badge for high severity', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('high')));

      const badge = article.querySelector('.__dissipate_shield_badge');
      expect(badge).not.toBeNull();
    });

    it('injects a badge for critical severity', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('critical')));

      const badge = article.querySelector('.__dissipate_shield_badge');
      expect(badge).not.toBeNull();
    });

    it('does not inject a badge for medium severity', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('medium')));

      const badge = article.querySelector('.__dissipate_shield_badge');
      expect(badge).toBeNull();
    });

    it('does not inject a badge for low severity', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('low')));

      const badge = article.querySelector('.__dissipate_shield_badge');
      expect(badge).toBeNull();
    });
  });

  // ── removeAllOverlays ───────────────────────────────────────────────────

  describe('removeAllOverlays', () => {
    it('removes shield attributes from decorated articles', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('high')));
      expect(article.hasAttribute('data-dissipate-shield')).toBe(true);

      removeAllOverlays();
      expect(article.hasAttribute('data-dissipate-shield')).toBe(false);
    });

    it('removes injected badges', () => {
      const article = makeTweetArticle();
      document.body.appendChild(article);

      applyDecision(article, makeDecision(true, makeEntry('critical')));
      expect(article.querySelector('.__dissipate_shield_badge')).not.toBeNull();

      removeAllOverlays();
      expect(article.querySelector('.__dissipate_shield_badge')).toBeNull();
    });

    it('is safe to call when no overlays are present', () => {
      expect(() => removeAllOverlays()).not.toThrow();
    });
  });

  // ── applyProfileBanner / removeProfileBanner ────────────────────────────

  describe('applyProfileBanner', () => {
    it('injects a banner into the primary column', () => {
      const primaryColumn = document.createElement('div');
      primaryColumn.setAttribute('data-testid', 'primaryColumn');
      document.body.appendChild(primaryColumn);

      applyProfileBanner(makeEntry('high'));

      const banner = document.getElementById('__dissipate_shield_banner');
      expect(banner).not.toBeNull();
    });

    it('is idempotent — does not inject a second banner', () => {
      const primaryColumn = document.createElement('div');
      primaryColumn.setAttribute('data-testid', 'primaryColumn');
      document.body.appendChild(primaryColumn);

      applyProfileBanner(makeEntry('critical'));
      applyProfileBanner(makeEntry('critical'));

      const banners = document.querySelectorAll('#__dissipate_shield_banner');
      expect(banners.length).toBe(1);
    });
  });

  describe('removeProfileBanner', () => {
    it('removes an existing banner', () => {
      const primaryColumn = document.createElement('div');
      primaryColumn.setAttribute('data-testid', 'primaryColumn');
      document.body.appendChild(primaryColumn);

      applyProfileBanner(makeEntry('high'));
      expect(document.getElementById('__dissipate_shield_banner')).not.toBeNull();

      removeProfileBanner();
      expect(document.getElementById('__dissipate_shield_banner')).toBeNull();
    });

    it('is safe to call when no banner exists', () => {
      expect(() => removeProfileBanner()).not.toThrow();
    });
  });
});
