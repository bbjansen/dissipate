import { describe, it, expect } from 'vitest';

import {
  isBlueskyFeedUrl,
  parseBlueskyFeedResponse,
} from '../../src/platform/bluesky/bluesky.api-parser';

const SESSION = 'sess-bsky-0001';

/**
 * Real-shaped `app.bsky.feed.getTimeline` response fragment. Three posts:
 *   1. text-only post (no embed)
 *   2. post with an image embed (app.bsky.embed.images#view → has_media)
 *   3. post with an external-link embed (app.bsky.embed.external#view → has_url)
 */
const TIMELINE_FIXTURE = {
  feed: [
    {
      post: {
        uri: 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3lkexamplerkey1',
        cid: 'bafyreib2rxk3rh6kzwq6example1',
        author: {
          did: 'did:plc:z72i7hdynmk6r22z27h6tvur',
          handle: 'bsky.app',
          displayName: 'Bluesky',
        },
        record: {
          $type: 'app.bsky.feed.post',
          text: 'Hello from the Bluesky team.',
          createdAt: '2026-06-01T12:00:00.000Z',
          langs: ['en'],
        },
        replyCount: 12,
        repostCount: 34,
        likeCount: 567,
        quoteCount: 8,
        indexedAt: '2026-06-01T12:00:05.000Z',
      },
    },
    {
      post: {
        uri: 'at://did:plc:abcauthorwithimage00000/app.bsky.feed.post/3lkexamplerkey2',
        cid: 'bafyreib2rxk3rh6kzwq6example2',
        author: {
          did: 'did:plc:abcauthorwithimage00000',
          handle: 'photographer.bsky.social',
        },
        record: {
          $type: 'app.bsky.feed.post',
          text: 'A photo I took this morning',
          createdAt: '2026-06-02T08:30:00.000Z',
          langs: ['en', 'fr'],
        },
        embed: {
          $type: 'app.bsky.embed.images#view',
          images: [{ thumb: 'https://cdn.bsky.app/img/thumb.jpg', alt: '' }],
        },
        replyCount: 3,
        repostCount: 9,
        likeCount: 120,
        quoteCount: 0,
        indexedAt: '2026-06-02T08:30:02.000Z',
      },
    },
    {
      post: {
        uri: 'at://did:plc:extlinkauthor0000000000/app.bsky.feed.post/3lkexamplerkey3',
        cid: 'bafyreib2rxk3rh6kzwq6example3',
        author: {
          did: 'did:plc:extlinkauthor0000000000',
          handle: 'news.bsky.social',
        },
        record: {
          $type: 'app.bsky.feed.post',
          text: 'Read this article',
          createdAt: '2026-06-03T15:45:00.000Z',
          langs: ['de'],
        },
        embed: {
          $type: 'app.bsky.embed.external#view',
          external: { uri: 'https://example.com/article', title: 'Article' },
        },
        replyCount: 1,
        repostCount: 2,
        likeCount: 5,
        quoteCount: 1,
        indexedAt: '2026-06-03T15:45:01.000Z',
      },
    },
  ],
};

describe('isBlueskyFeedUrl', () => {
  it('matches getTimeline / getAuthorFeed / getFeed XRPC methods on any host', () => {
    expect(
      isBlueskyFeedUrl(
        'https://mushroom.us-east.host.bsky.network/xrpc/app.bsky.feed.getTimeline?limit=30'
      )
    ).toBe(true);
    expect(
      isBlueskyFeedUrl('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=x')
    ).toBe(true);
    expect(isBlueskyFeedUrl('https://bsky.social/xrpc/app.bsky.feed.getFeed?feed=at://x')).toBe(
      true
    );
  });

  it('does not match non-feed XRPC or unrelated URLs', () => {
    expect(isBlueskyFeedUrl('https://bsky.social/xrpc/app.bsky.actor.getProfile?actor=x')).toBe(
      false
    );
    expect(isBlueskyFeedUrl('https://x.com/i/api/graphql/abc/HomeTimeline')).toBe(false);
  });
});

describe('parseBlueskyFeedResponse', () => {
  it('returns an empty array for a body without a feed array', () => {
    expect(parseBlueskyFeedResponse({}, SESSION)).toEqual([]);
    expect(parseBlueskyFeedResponse(null, SESSION)).toEqual([]);
    expect(parseBlueskyFeedResponse({ feed: 'nope' }, SESSION)).toEqual([]);
  });

  it('parses every post in the feed into a RawObservation', () => {
    const obs = parseBlueskyFeedResponse(TIMELINE_FIXTURE, SESSION);
    expect(obs).toHaveLength(3);
  });

  it('maps the text-only post fields exactly like the Twitter parser', () => {
    const first = parseBlueskyFeedResponse(TIMELINE_FIXTURE, SESSION)[0]!;
    expect(first.platform).toBe('bluesky');
    // post id = trailing rkey of the at:// uri, stored raw
    expect(first.platform_post_id).toBe('3lkexamplerkey1');
    // author id = author.did, stored RAW / un-hashed
    expect(first.platform_author_id).toBe('did:plc:z72i7hdynmk6r22z27h6tvur');
    expect(first.obs_type).toBe('post');
    expect(first.raw_text).toBe('Hello from the Bluesky team.');
    expect(first.text_length).toBe('Hello from the Bluesky team.'.length);
    expect(first.observed_at).toBe('2026-06-01T12:00:00.000Z');
    expect(first.language).toBe('en');
    expect(first.likes).toBe(567);
    expect(first.reposts).toBe(34);
    expect(first.replies).toBe(12);
    expect(first.quotes).toBe(8);
    expect(first.source_app).toBe('bsky.app');
    expect(first.collector_session_id).toBe(SESSION);
    // Fields Bluesky doesn't provide use the same empty defaults as Twitter
    expect(first.views).toBe(0);
    expect(first.bookmarks).toBe(0);
    expect(first.hashtags).toEqual([]);
    expect(first.urls).toEqual([]);
    expect(first.media_count).toBe(0);
    expect(first.cascade_depth).toBe(0);
    // text-only post → neither media nor url
    expect(first.has_media).toBe(false);
    expect(first.has_url).toBe(false);
  });

  it('marks image embeds as has_media and uses the first lang', () => {
    const withImage = parseBlueskyFeedResponse(TIMELINE_FIXTURE, SESSION)[1]!;
    expect(withImage.platform_post_id).toBe('3lkexamplerkey2');
    expect(withImage.has_media).toBe(true);
    expect(withImage.has_url).toBe(false);
    // language is the FIRST element of record.langs
    expect(withImage.language).toBe('en');
    expect(withImage.likes).toBe(120);
  });

  it('marks external-link embeds as has_url', () => {
    const external = parseBlueskyFeedResponse(TIMELINE_FIXTURE, SESSION)[2]!;
    expect(external.platform_post_id).toBe('3lkexamplerkey3');
    expect(external.has_url).toBe(true);
    expect(external.has_media).toBe(false);
    expect(external.language).toBe('de');
  });

  it('falls back to indexedAt when record.createdAt is missing', () => {
    const body = {
      feed: [
        {
          post: {
            uri: 'at://did:plc:fallbackauthor000000000/app.bsky.feed.post/rkeyfallback',
            author: { did: 'did:plc:fallbackauthor000000000', handle: 'x.bsky.social' },
            record: { text: 'no createdAt here' },
            indexedAt: '2026-06-04T00:00:00.000Z',
            likeCount: 1,
          },
        },
      ],
    };
    const obs = parseBlueskyFeedResponse(body, SESSION)[0]!;
    expect(obs.observed_at).toBe('2026-06-04T00:00:00.000Z');
  });

  it('skips posts missing a uri or author did', () => {
    const body = {
      feed: [
        { post: { author: { did: 'did:plc:x' }, record: { text: 'no uri' } } },
        { post: { uri: 'at://did:plc:y/app.bsky.feed.post/z', record: { text: 'no author did' } } },
      ],
    };
    expect(parseBlueskyFeedResponse(body, SESSION)).toEqual([]);
  });
});
