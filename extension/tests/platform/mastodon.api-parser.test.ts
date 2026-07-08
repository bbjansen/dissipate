import { describe, it, expect } from 'vitest';

import {
  isMastodonTimelineUrl,
  parseMastodonTimelineResponse,
  stripHtml,
} from '../../src/platform/mastodon/mastodon.api-parser';

const SESSION = 'sess-masto-0001';

/**
 * Real-shaped `GET /api/v1/timelines/home` response fragment (a JSON ARRAY of
 * Status entities — https://docs.joinmastodon.org/entities/Status/). Three
 * statuses:
 *   1. plain text-only post
 *   2. post with media_attachments + tags + a card (has_media, has_url, hashtags)
 *   3. a reply (in_reply_to_id set → obs_type 'reply')
 */
const TIMELINE_FIXTURE = [
  {
    id: '111111111111111111',
    created_at: '2026-06-01T12:00:00.000Z',
    in_reply_to_id: null,
    language: 'en',
    uri: 'https://mastodon.social/users/alice/statuses/111111111111111111',
    url: 'https://mastodon.social/@alice/111111111111111111',
    replies_count: 12,
    reblogs_count: 34,
    favourites_count: 567,
    content: '<p>Hello from the fediverse.</p>',
    reblog: null,
    card: null,
    account: {
      id: '900000000000000001',
      username: 'alice',
      acct: 'alice',
    },
    media_attachments: [],
    tags: [],
  },
  {
    id: '222222222222222222',
    created_at: '2026-06-02T08:30:00.000Z',
    in_reply_to_id: null,
    language: 'fr',
    uri: 'https://hachyderm.io/users/bob/statuses/222222222222222222',
    url: 'https://hachyderm.io/@bob/222222222222222222',
    replies_count: 3,
    reblogs_count: 9,
    favourites_count: 120,
    content: '<p>A photo from this morning <a href="https://x">#nature</a> &amp; more</p>',
    reblog: null,
    card: { url: 'https://example.com/preview', title: 'Preview' },
    account: {
      id: '900000000000000002',
      username: 'bob',
      acct: 'bob@hachyderm.io',
    },
    media_attachments: [{ id: '1', type: 'image', url: 'https://cdn/img.jpg' }],
    tags: [{ name: 'nature', url: 'https://hachyderm.io/tags/nature' }],
  },
  {
    id: '333333333333333333',
    created_at: '2026-06-03T15:45:00.000Z',
    in_reply_to_id: '111111111111111111',
    language: null,
    uri: 'https://infosec.exchange/users/carol/statuses/333333333333333333',
    url: 'https://infosec.exchange/@carol/333333333333333333',
    replies_count: 1,
    reblogs_count: 2,
    favourites_count: 5,
    content: '<p>Great point, I agree!</p>',
    reblog: null,
    card: null,
    account: {
      id: '900000000000000003',
      username: 'carol',
      acct: 'carol@infosec.exchange',
    },
    media_attachments: [],
    tags: [],
  },
];

describe('isMastodonTimelineUrl', () => {
  it('matches home / public / tag timeline paths on any instance host', () => {
    expect(isMastodonTimelineUrl('https://mastodon.social/api/v1/timelines/home?limit=20')).toBe(
      true
    );
    expect(isMastodonTimelineUrl('https://hachyderm.io/api/v1/timelines/public?local=true')).toBe(
      true
    );
    expect(
      isMastodonTimelineUrl('https://infosec.exchange/api/v1/timelines/tag/infosec?limit=40')
    ).toBe(true);
  });

  it('does not match non-timeline REST or unrelated URLs', () => {
    expect(
      isMastodonTimelineUrl('https://mastodon.social/api/v1/accounts/verify_credentials')
    ).toBe(false);
    expect(isMastodonTimelineUrl('https://x.com/i/api/graphql/abc/HomeTimeline')).toBe(false);
    expect(
      isMastodonTimelineUrl('https://public.api.bsky.app/xrpc/app.bsky.feed.getTimeline')
    ).toBe(false);
  });
});

describe('stripHtml', () => {
  it('strips tags and decodes entities to plain text', () => {
    expect(stripHtml('<p>Hello <a href="x">world</a> &amp; more</p>')).toBe('Hello world & more');
  });

  it('inserts spacing at block boundaries and <br>', () => {
    expect(stripHtml('<p>one</p><p>two</p>')).toBe('one two');
    expect(stripHtml('line1<br>line2')).toBe('line1 line2');
  });

  it('decodes numeric decimal and hex entities', () => {
    expect(stripHtml('it&#8217;s')).toBe('it’s');
    expect(stripHtml('it&#x2019;s')).toBe('it’s');
  });

  it('returns empty string for empty input', () => {
    expect(stripHtml('')).toBe('');
  });
});

describe('parseMastodonTimelineResponse', () => {
  it('returns an empty array for a body that is not an array', () => {
    expect(parseMastodonTimelineResponse({}, SESSION)).toEqual([]);
    expect(parseMastodonTimelineResponse(null, SESSION)).toEqual([]);
    expect(parseMastodonTimelineResponse({ statuses: [] }, SESSION)).toEqual([]);
  });

  it('parses every status in the array into a RawObservation', () => {
    const obs = parseMastodonTimelineResponse(TIMELINE_FIXTURE, SESSION);
    expect(obs).toHaveLength(3);
  });

  it('maps the plain text-only post fields exactly like the Bluesky parser', () => {
    const first = parseMastodonTimelineResponse(TIMELINE_FIXTURE, SESSION)[0]!;
    expect(first.platform).toBe('mastodon');
    expect(first.platform_post_id).toBe('111111111111111111');
    // author id = account.id, stored RAW / un-hashed
    expect(first.platform_author_id).toBe('900000000000000001');
    expect(first.obs_type).toBe('post');
    expect(first.raw_text).toBe('Hello from the fediverse.');
    expect(first.text_length).toBe('Hello from the fediverse.'.length);
    expect(first.observed_at).toBe('2026-06-01T12:00:00.000Z');
    expect(first.language).toBe('en');
    expect(first.likes).toBe(567);
    expect(first.reposts).toBe(34);
    expect(first.replies).toBe(12);
    expect(first.quotes).toBe(0);
    expect(first.source_app).toBe('mastodon');
    expect(first.collector_session_id).toBe(SESSION);
    // Fields Mastodon doesn't provide use the same empty defaults as Bluesky
    expect(first.views).toBe(0);
    expect(first.bookmarks).toBe(0);
    expect(first.hashtags).toEqual([]);
    expect(first.urls).toEqual([]);
    expect(first.media_count).toBe(0);
    expect(first.cascade_depth).toBe(0);
    expect(first.has_media).toBe(false);
    expect(first.has_url).toBe(false);
  });

  it('marks media_attachments as has_media, card as has_url, and maps tags → hashtags', () => {
    const withMedia = parseMastodonTimelineResponse(TIMELINE_FIXTURE, SESSION)[1]!;
    expect(withMedia.platform_post_id).toBe('222222222222222222');
    expect(withMedia.has_media).toBe(true);
    expect(withMedia.has_url).toBe(true);
    expect(withMedia.hashtags).toEqual(['nature']);
    expect(withMedia.language).toBe('fr');
    // content HTML is stripped + entities decoded
    expect(withMedia.raw_text).toBe('A photo from this morning #nature & more');
    expect(withMedia.likes).toBe(120);
  });

  it('classifies a status with in_reply_to_id as a reply and defaults null language to und', () => {
    const reply = parseMastodonTimelineResponse(TIMELINE_FIXTURE, SESSION)[2]!;
    expect(reply.platform_post_id).toBe('333333333333333333');
    expect(reply.obs_type).toBe('reply');
    // language null → 'und'
    expect(reply.language).toBe('und');
    expect(reply.has_media).toBe(false);
    expect(reply.has_url).toBe(false);
  });

  it('classifies a boost (reblog !== null) as a repost and reads inner content/counts', () => {
    const body = [
      {
        id: '444444444444444444',
        created_at: '2026-06-04T00:00:00.000Z',
        in_reply_to_id: null,
        language: null,
        content: '',
        replies_count: 0,
        reblogs_count: 0,
        favourites_count: 0,
        card: null,
        media_attachments: [],
        tags: [],
        account: { id: '900000000000000004', username: 'booster', acct: 'booster' },
        reblog: {
          id: '555555555555555555',
          created_at: '2026-06-01T00:00:00.000Z',
          language: 'en',
          content: '<p>Original boosted content</p>',
          replies_count: 7,
          reblogs_count: 11,
          favourites_count: 42,
          card: { url: 'https://example.com/a' },
          media_attachments: [{ id: '9', type: 'image', url: 'https://cdn/x.jpg' }],
          tags: [{ name: 'boosted', url: 'https://x/tags/boosted' }],
          account: { id: '900000000000000005', username: 'original', acct: 'original@x' },
        },
      },
    ];
    const obs = parseMastodonTimelineResponse(body, SESSION)[0]!;
    expect(obs.obs_type).toBe('repost');
    // Content and counts come from the inner reblog.
    expect(obs.raw_text).toBe('Original boosted content');
    expect(obs.likes).toBe(42);
    expect(obs.reposts).toBe(11);
    expect(obs.replies).toBe(7);
    expect(obs.language).toBe('en');
    expect(obs.has_media).toBe(true);
    expect(obs.has_url).toBe(true);
    expect(obs.hashtags).toEqual(['boosted']);
  });

  it('skips statuses missing an id or account id', () => {
    const body = [
      { account: { id: '900000000000000009' }, created_at: '2026-06-05T00:00:00.000Z' },
      { id: '666666666666666666', created_at: '2026-06-05T00:00:00.000Z' },
    ];
    expect(parseMastodonTimelineResponse(body, SESSION)).toEqual([]);
  });
});
