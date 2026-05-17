import { describe, it, expect, beforeEach } from 'vitest';
import { FeedOverlay } from '../src/content-scripts/ui/feed-overlay';

const POST_HASH = 'p'.repeat(64);

describe('FeedOverlay', () => {
  let overlay: FeedOverlay;
  let article: HTMLElement;

  beforeEach(() => {
    overlay = new FeedOverlay();
    article = document.createElement('article');
    document.body.appendChild(article);
  });

  it('injects a badge element into the article', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    expect(article.querySelector('[data-dissipate-badge]')).not.toBeNull();
  });

  it('displays the bot risk percentage in the badge text', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    expect(article.querySelector('[data-dissipate-badge]')!.textContent).toContain('75%');
  });

  it('does not inject duplicate badges on repeated calls', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    overlay.setBotScore(article, POST_HASH, 0.80);
    expect(article.querySelectorAll('[data-dissipate-badge]').length).toBe(1);
  });

  it('updates the score text if badge already exists', () => {
    overlay.setBotScore(article, POST_HASH, 0.30);
    overlay.setBotScore(article, POST_HASH, 0.90);
    expect(article.querySelector('[data-dissipate-badge]')!.textContent).toContain('90%');
  });

  it('marks co-action attribute when setCoActionAlert is called', () => {
    overlay.setCoActionAlert(article, POST_HASH, true);
    const badge = article.querySelector('[data-dissipate-badge]');
    expect(badge?.getAttribute('data-co-action')).toBe('true');
  });

  it('removes badge on clearBadge', () => {
    overlay.setBotScore(article, POST_HASH, 0.5);
    overlay.clearBadge(article);
    expect(article.querySelector('[data-dissipate-badge]')).toBeNull();
  });
});
