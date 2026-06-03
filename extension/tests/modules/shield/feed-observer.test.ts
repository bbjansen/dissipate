import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { startFeedObserver, stopFeedObserver } from '../../../src/modules/shield/feed-observer';

// JSDOM environment is configured in vitest.config.ts

function createFeedDom(): { feed: HTMLElement; section: HTMLElement } {
  const primaryColumn = document.createElement('div');
  primaryColumn.setAttribute('data-testid', 'primaryColumn');

  const section = document.createElement('section');
  section.setAttribute('role', 'region');

  primaryColumn.appendChild(section);
  document.body.appendChild(primaryColumn);

  return { feed: primaryColumn, section };
}

function createArticle(): HTMLElement {
  const article = document.createElement('article');
  article.setAttribute('data-testid', 'tweet');
  return article;
}

describe('feed-observer', () => {
  beforeEach(() => {
    // Clear DOM between tests
    document.body.innerHTML = '';
    // Ensure observer is stopped
    stopFeedObserver();
  });

  afterEach(() => {
    stopFeedObserver();
    document.body.innerHTML = '';
  });

  it('calls onPostVisible for articles already in the DOM on start', async () => {
    const { section } = createFeedDom();
    const article = createArticle();
    section.appendChild(article);

    const onPostVisible = vi.fn();
    startFeedObserver({ onPostVisible });

    // Allow the synchronous scan to complete
    await new Promise((r) => setTimeout(r, 10));
    expect(onPostVisible).toHaveBeenCalledWith(article);
  });

  it('calls onPostVisible when new articles are added after start', async () => {
    const { section } = createFeedDom();

    const onPostVisible = vi.fn();
    startFeedObserver({ onPostVisible });

    // Feed exists — observer attached immediately
    // Now add a new article
    const article = createArticle();
    section.appendChild(article);

    // Wait for MutationObserver + debounce (150 ms)
    await new Promise((r) => setTimeout(r, 300));
    expect(onPostVisible).toHaveBeenCalledWith(article);
  });

  it('does not call onPostVisible after stopFeedObserver', async () => {
    const { section } = createFeedDom();

    const onPostVisible = vi.fn();
    startFeedObserver({ onPostVisible });
    stopFeedObserver();

    const article = createArticle();
    section.appendChild(article);

    await new Promise((r) => setTimeout(r, 300));
    // We stopped before the article was added — callback should not be invoked
    // (unless the initial scan already ran)
    const afterStopCalls = onPostVisible.mock.calls.length;
    section.appendChild(createArticle());
    await new Promise((r) => setTimeout(r, 300));
    expect(onPostVisible.mock.calls.length).toBe(afterStopCalls); // no new calls
  });

  it('startFeedObserver is idempotent — second call is a no-op', async () => {
    const { section } = createFeedDom();

    const cb1 = vi.fn();
    const cb2 = vi.fn();

    startFeedObserver({ onPostVisible: cb1 });
    startFeedObserver({ onPostVisible: cb2 }); // should be ignored

    const article = createArticle();
    section.appendChild(article);
    await new Promise((r) => setTimeout(r, 300));

    // cb2 should NOT have been invoked — only cb1 was registered
    expect(cb2).not.toHaveBeenCalled();
  });

  it('calls onNavigate when the page path changes via popstate', async () => {
    createFeedDom();

    const onNavigate = vi.fn();
    startFeedObserver({ onPostVisible: vi.fn(), onNavigate });

    // Simulate a SPA navigation
    window.history.pushState({}, '', '/differentpath');
    window.dispatchEvent(new PopStateEvent('popstate'));

    await new Promise((r) => setTimeout(r, 10));
    expect(onNavigate).toHaveBeenCalled();
  });
});
