import { describe, it, expect, beforeEach, vi } from 'vitest';

import { BlueskyInterceptor } from '../../src/platform/bluesky/bluesky.interceptor';
import { interceptorRegistry } from '../../src/platform/interceptor.registry';
import { MastodonInterceptor } from '../../src/platform/mastodon/mastodon.interceptor';
import { TwitterInterceptor } from '../../src/platform/twitter/twitter.interceptor';

const SESSION = 'sess-registry-0001';

// Minimal, real-shaped bodies for each platform so we can assert the registry
// dispatched to the correct parser by inspecting the resulting platform field.
const BSKY_BODY = {
  feed: [
    {
      post: {
        uri: 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/rkey1',
        author: { did: 'did:plc:z72i7hdynmk6r22z27h6tvur', handle: 'bsky.app' },
        record: { text: 'bsky post', createdAt: '2026-06-01T12:00:00.000Z', langs: ['en'] },
        replyCount: 0,
        repostCount: 0,
        likeCount: 1,
        quoteCount: 0,
        indexedAt: '2026-06-01T12:00:00.000Z',
      },
    },
  ],
};

// X GraphQL HomeTimeline shape reduced to the single item the parser needs.
const X_BODY = {
  data: {
    home: {
      home_timeline_urt: {
        instructions: [
          {
            type: 'TimelineAddEntries',
            entries: [
              {
                content: {
                  entryType: 'TimelineTimelineItem',
                  itemContent: {
                    itemType: 'TimelineTweet',
                    tweet_results: {
                      result: {
                        __typename: 'Tweet',
                        rest_id: '1999',
                        legacy: {
                          id_str: '1999',
                          created_at: 'Wed Jun 01 12:00:00 +0000 2026',
                          full_text: 'x post',
                          favorite_count: 5,
                        },
                        core: {
                          user_results: {
                            result: { legacy: { screen_name: 'alice' } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            ],
          },
        ],
      },
    },
  },
};

// Minimal Mastodon home-timeline body (JSON array of Status entities).
const MASTODON_BODY = [
  {
    id: '111111111111111111',
    created_at: '2026-06-01T12:00:00.000Z',
    in_reply_to_id: null,
    language: 'en',
    content: '<p>masto post</p>',
    replies_count: 0,
    reblogs_count: 0,
    favourites_count: 1,
    reblog: null,
    card: null,
    account: { id: '900000000000000001', username: 'alice', acct: 'alice' },
    media_attachments: [],
    tags: [],
  },
];

describe('interceptorRegistry dispatch', () => {
  beforeEach(() => {
    // The registry is a module-level singleton; register the same interceptors
    // the production interceptor entry registers.
    interceptorRegistry.register(new TwitterInterceptor());
    interceptorRegistry.register(new BlueskyInterceptor());
    interceptorRegistry.register(new MastodonInterceptor());
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  it('resolves an X GraphQL URL to the Twitter interceptor', () => {
    const interceptor = interceptorRegistry.resolve(
      'https://x.com/i/api/graphql/abc123/HomeTimeline'
    );
    expect(interceptor?.platform).toBe('x_twitter');
  });

  it('resolves a Bluesky feed XRPC URL to the Bluesky interceptor', () => {
    const interceptor = interceptorRegistry.resolve(
      'https://public.api.bsky.app/xrpc/app.bsky.feed.getTimeline?limit=30'
    );
    expect(interceptor?.platform).toBe('bluesky');
  });

  it('resolves a Mastodon home timeline URL to the Mastodon interceptor', () => {
    const interceptor = interceptorRegistry.resolve(
      'https://mastodon.social/api/v1/timelines/home?limit=20'
    );
    expect(interceptor?.platform).toBe('mastodon');
  });

  it('returns null for an unrelated URL', () => {
    expect(interceptorRegistry.resolve('https://example.com/api/data')).toBeNull();
  });

  it('dispatches X URLs to the X parser and produces x_twitter observations', () => {
    const obs = interceptorRegistry.parse(
      'https://x.com/i/api/graphql/abc123/HomeTimeline',
      X_BODY,
      SESSION
    );
    expect(obs).toHaveLength(1);
    expect(obs[0]!.platform).toBe('x_twitter');
    expect(obs[0]!.platform_post_id).toBe('1999');
    expect(obs[0]!.platform_author_id).toBe('alice');
  });

  it('dispatches bsky URLs to the Bluesky parser and produces bluesky observations', () => {
    const obs = interceptorRegistry.parse(
      'https://public.api.bsky.app/xrpc/app.bsky.feed.getTimeline?limit=30',
      BSKY_BODY,
      SESSION
    );
    expect(obs).toHaveLength(1);
    expect(obs[0]!.platform).toBe('bluesky');
    expect(obs[0]!.platform_post_id).toBe('rkey1');
    expect(obs[0]!.platform_author_id).toBe('did:plc:z72i7hdynmk6r22z27h6tvur');
  });

  it('dispatches Mastodon URLs to the Mastodon parser and produces mastodon observations', () => {
    const obs = interceptorRegistry.parse(
      'https://mastodon.social/api/v1/timelines/home?limit=20',
      MASTODON_BODY,
      SESSION
    );
    expect(obs).toHaveLength(1);
    expect(obs[0]!.platform).toBe('mastodon');
    expect(obs[0]!.platform_post_id).toBe('111111111111111111');
    expect(obs[0]!.platform_author_id).toBe('900000000000000001');
  });

  it('does not dispatch an X body through the Bluesky parser (no cross-talk)', () => {
    // A bsky URL with an X-shaped body yields nothing — the Bluesky parser only
    // understands the { feed: [...] } shape.
    const obs = interceptorRegistry.parse(
      'https://public.api.bsky.app/xrpc/app.bsky.feed.getTimeline',
      X_BODY,
      SESSION
    );
    expect(obs).toEqual([]);
  });
});
