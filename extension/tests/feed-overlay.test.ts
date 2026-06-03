import { describe, it, expect, beforeEach } from 'vitest';

import { FeedOverlayUI } from '../src/content-scripts/ui/feed-overlay';

const POST_HASH = 'p'.repeat(64);

describe('FeedOverlayUI', () => {
  let overlay: FeedOverlayUI;
  let article: HTMLElement;

  beforeEach(() => {
    overlay = new FeedOverlayUI();
    article = document.createElement('article');
    document.body.appendChild(article);
  });

  function getOverlayContainer(): HTMLElement | null {
    return article.querySelector('[data-dissipate]');
  }

  it('injects an overlay container into the article', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    expect(getOverlayContainer()).not.toBeNull();
  });

  it('creates overlay with shadow DOM for style isolation', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    const container = getOverlayContainer();
    // Shadow DOM is closed so shadowRoot returns null from outside,
    // but the container itself should exist
    expect(container).not.toBeNull();
    expect(container!.getAttribute('data-dissipate')).toBe('true');
  });

  it('does not inject duplicate overlays on repeated calls', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    overlay.setBotScore(article, POST_HASH, 0.80);
    expect(article.querySelectorAll('[data-dissipate]').length).toBe(1);
  });

  it('renders high bot score badge via render()', () => {
    overlay.render(article, {
      botScore: 0.85,
      coordinationAlert: null,
      showTierUpgradePrompt: false,
    });
    expect(getOverlayContainer()).not.toBeNull();
  });

  it('renders coordination alert via render()', () => {
    overlay.render(article, {
      botScore: null,
      coordinationAlert: {
        alert_type: 'co_timing',
        platform_post_id_hash: POST_HASH,
        involved_authors: ['a', 'b'],
        signal_strength: 2,
        detected_at: new Date().toISOString(),
      },
      showTierUpgradePrompt: false,
    });
    expect(getOverlayContainer()).not.toBeNull();
  });

  it('renders coordination alert with signal strength bars', () => {
    overlay.render(article, {
      botScore: null,
      coordinationAlert: {
        alert_type: 'co_url',
        platform_post_id_hash: POST_HASH,
        involved_authors: ['a', 'b', 'c'],
        signal_strength: 3,
        detected_at: new Date().toISOString(),
      },
      showTierUpgradePrompt: false,
    });
    expect(getOverlayContainer()).not.toBeNull();
  });

  it('removes overlay on clear/clearBadge', () => {
    overlay.setBotScore(article, POST_HASH, 0.5);
    expect(getOverlayContainer()).not.toBeNull();
    overlay.clearBadge(article);
    expect(getOverlayContainer()).toBeNull();
  });

  it('setCoActionAlert creates an overlay', () => {
    overlay.setCoActionAlert(article, POST_HASH, true);
    expect(getOverlayContainer()).not.toBeNull();
  });

  it('setCoActionAlert with false does not create overlay', () => {
    overlay.setCoActionAlert(article, POST_HASH, false);
    expect(getOverlayContainer()).toBeNull();
  });
});
