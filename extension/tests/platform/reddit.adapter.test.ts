import { describe, it, expect, beforeEach } from 'vitest';

import { RedditAdapter } from '../../src/platform/reddit/reddit.adapter';

function buildRedditThing({
  author = 'WorldNewsMods',
  fullname = 't3_1uqhumy',
  subreddit = 'worldnews',
  timestamp = '1783483439000',
  score = '441',
  comments = '233',
  permalink = '/r/worldnews/comments/1uqhumy/example/',
  domain = 'reddit.com',
  title = 'Example headline about world news',
}: {
  author?: string;
  fullname?: string;
  subreddit?: string;
  timestamp?: string;
  score?: string;
  comments?: string;
  permalink?: string;
  domain?: string;
  title?: string;
} = {}): Element {
  const thing = document.createElement('div');
  thing.className = 'thing link';
  thing.setAttribute('data-author', author);
  thing.setAttribute('data-fullname', fullname);
  thing.setAttribute('data-subreddit', subreddit);
  thing.setAttribute('data-timestamp', timestamp);
  thing.setAttribute('data-score', score);
  thing.setAttribute('data-comments-count', comments);
  thing.setAttribute('data-permalink', permalink);
  thing.setAttribute('data-domain', domain);

  const titleLink = document.createElement('a');
  titleLink.className = 'title';
  titleLink.href = permalink;
  titleLink.textContent = title;
  thing.appendChild(titleLink);

  const authorLink = document.createElement('a');
  authorLink.className = 'author';
  authorLink.textContent = author;
  thing.appendChild(authorLink);

  const commentsLink = document.createElement('a');
  commentsLink.className = 'comments';
  commentsLink.textContent = `${comments} comments`;
  thing.appendChild(commentsLink);

  const scoreSpan = document.createElement('span');
  scoreSpan.className = 'score unvoted';
  scoreSpan.textContent = score;
  thing.appendChild(scoreSpan);

  return thing;
}

describe('RedditAdapter', () => {
  let adapter: RedditAdapter;

  beforeEach(() => {
    adapter = new RedditAdapter();
  });

  it('returns null for non-thing elements', () => {
    expect(adapter.extractObservation(document.createElement('div'))).toBeNull();
  });

  it('returns null when the data-timestamp attribute is missing', () => {
    const thing = document.createElement('div');
    thing.className = 'thing link';
    thing.setAttribute('data-author', 'someone');
    thing.setAttribute('data-fullname', 't3_abc');
    expect(adapter.extractObservation(thing)).toBeNull();
  });

  it('returns null when the author is missing', () => {
    const thing = document.createElement('div');
    thing.className = 'thing link';
    thing.setAttribute('data-timestamp', '1783483439000');
    expect(adapter.extractObservation(thing)).toBeNull();
  });

  it('extracts a full post observation from a div.thing.link', () => {
    const obs = adapter.extractObservation(buildRedditThing());
    expect(obs).not.toBeNull();
    expect(obs!.platform).toBe('reddit');
    // t3_ prefix stripped from the raw post id
    expect(obs!.platform_post_id).toBe('1uqhumy');
    expect(obs!.platform_author_id).toBe('worldnewsmods');
    expect(obs!.obs_type).toBe('post');
    expect(obs!.raw_text).toBe('Example headline about world news');
    expect(obs!.text_length).toBe('Example headline about world news'.length);
    expect(obs!.likes).toBe(441);
    expect(obs!.replies).toBe(233);
    expect(obs!.source_app).toBe('old.reddit.com');
  });

  it('maps data-timestamp epoch millis to an ISO 8601 observed_at', () => {
    const obs = adapter.extractObservation(buildRedditThing({ timestamp: '1783483439000' }));
    expect(obs!.observed_at).toBe(new Date(1783483439000).toISOString());
  });

  it('marks link posts (external domain) as has_url=true', () => {
    const obs = adapter.extractObservation(buildRedditThing({ domain: 'reddit.com' }));
    expect(obs!.has_url).toBe(true);
  });

  it('marks self/text posts (self.<subreddit> domain) as has_url=false', () => {
    const obs = adapter.extractObservation(
      buildRedditThing({ subreddit: 'worldnews', domain: 'self.worldnews' })
    );
    expect(obs!.has_url).toBe(false);
  });

  it('extracts when passed a container that only matches via querySelector', () => {
    const wrapper = document.createElement('div');
    wrapper.appendChild(buildRedditThing({ fullname: 't3_wrapped' }));
    const obs = adapter.extractObservation(wrapper);
    expect(obs).not.toBeNull();
    expect(obs!.platform_post_id).toBe('wrapped');
  });

  it('falls back to the score text node when data-score is absent', () => {
    const thing = buildRedditThing({ score: '1234' });
    thing.removeAttribute('data-score');
    const obs = adapter.extractObservation(thing);
    expect(obs!.likes).toBe(1234);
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
