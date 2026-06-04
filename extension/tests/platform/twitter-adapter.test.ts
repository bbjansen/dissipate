import { describe, it, expect, beforeEach } from 'vitest';

import { TwitterAdapter } from '../../src/platform/twitter/twitter.adapter';

function buildTweetArticle({
  handle = '@alice',
  datetime = '2026-05-17T10:00:00.000Z',
  text = 'Hello world',
  statusId = '1234567890',
  likes = '42',
}: {
  handle?: string;
  datetime?: string;
  text?: string;
  statusId?: string;
  likes?: string;
} = {}): Element {
  const article = document.createElement('article');
  article.setAttribute('data-testid', 'tweet');

  const userNameDiv = document.createElement('div');
  userNameDiv.setAttribute('data-testid', 'User-Name');
  const handleLink = document.createElement('a');
  handleLink.href = `https://x.com/${handle.replace('@', '')}`;
  const handleSpan = document.createElement('span');
  handleSpan.textContent = handle;
  handleLink.appendChild(handleSpan);
  userNameDiv.appendChild(handleLink);
  article.appendChild(userNameDiv);

  const time = document.createElement('time');
  time.setAttribute('datetime', datetime);
  article.appendChild(time);

  const textDiv = document.createElement('div');
  textDiv.setAttribute('data-testid', 'tweetText');
  textDiv.textContent = text;
  article.appendChild(textDiv);

  const link = document.createElement('a');
  link.href = `https://x.com/alice/status/${statusId}`;
  article.appendChild(link);

  const likeDiv = document.createElement('div');
  likeDiv.setAttribute('data-testid', 'like');
  const likeSpan = document.createElement('span');
  likeSpan.setAttribute('data-testid', 'app-text-transition-container');
  likeSpan.textContent = likes;
  likeDiv.appendChild(likeSpan);
  article.appendChild(likeDiv);

  return article;
}

describe('TwitterAdapter', () => {
  let adapter: TwitterAdapter;

  beforeEach(() => {
    adapter = new TwitterAdapter();
  });

  it('returns null for non-tweet elements', () => {
    expect(adapter.extractObservation(document.createElement('div'))).toBeNull();
  });

  it('returns null when timestamp is missing', () => {
    const article = document.createElement('article');
    article.setAttribute('data-testid', 'tweet');
    expect(adapter.extractObservation(article)).toBeNull();
  });

  it('extracts post observation from a tweet article', () => {
    const article = buildTweetArticle({ handle: '@alice', statusId: '999' });
    const obs = adapter.extractObservation(article);
    expect(obs).not.toBeNull();
    expect(obs!.platform).toBe('x_twitter');
    expect(obs!.platform_author_id).toBe('alice');
    expect(obs!.platform_post_id).toBe('999');
    expect(obs!.obs_type).toBe('post');
  });

  it('parses K-suffixed like counts', () => {
    const obs = adapter.extractObservation(buildTweetArticle({ likes: '1.2K' }));
    expect(obs!.likes).toBe(1200);
  });

  it('parses M-suffixed like counts', () => {
    const obs = adapter.extractObservation(buildTweetArticle({ likes: '3.5M' }));
    expect(obs!.likes).toBe(3_500_000);
  });

  it('sets raw_text from tweetText div', () => {
    const obs = adapter.extractObservation(buildTweetArticle({ text: 'Test post content' }));
    expect(obs!.raw_text).toBe('Test post content');
  });

  it('validateSelectors: returns feed_found=false when DOM is empty', () => {
    document.body.replaceChildren();
    expect(adapter.validateSelectors().feed_found).toBe(false);
  });

  it('updateSelectors: ignores config with lower or equal version', () => {
    const original = adapter.getSelectors().feed_container;
    adapter.updateSelectors({ ...adapter.getSelectors(), version: 0, feed_container: 'CHANGED' });
    expect(adapter.getSelectors().feed_container).toBe(original);
  });
});
