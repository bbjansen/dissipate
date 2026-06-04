import { describe, it, expect } from 'vitest';
import { mapTweetToObservation } from '../src/pipeline/mapper.js';
import { hmacHex, sha256Hex } from '../src/pipeline/pseudonymizer.js';
import type { RawTweet } from '../src/parser/tweet.parser.js';

const KEY = Buffer.alloc(32, 0xab);

function makeTweet(overrides: Partial<RawTweet> = {}): RawTweet {
  return {
    restId: '123',
    authorRestId: '456',
    authorScreenName: 'test',
    authorCreatedAt: 'Mon Jan 01 00:00:00 +0000 2020',
    authorFollowers: 100,
    authorFollowing: 50,
    fullText: 'hello world',
    createdAt: 'Mon May 19 12:00:00 +0000 2025',
    lang: 'en',
    conversationId: '123',
    inReplyToStatusId: null,
    repostOfId: null,
    favoriteCount: 10,
    retweetCount: 5,
    replyCount: 2,
    quoteCount: 1,
    bookmarkCount: 0,
    viewCount: 1000,
    possiblySensitive: false,
    hashtags: ['test'],
    urls: [],
    mediaKeys: [],
    mediaCount: 0,
    sourceApp: 'Web',
    obsType: 'post',
    isPromoted: false,
    promotedMetadata: null,
    adjacentAboveId: null,
    adjacentBelowId: null,
    ...overrides,
  };
}

describe('mapTweetToObservation', () => {
  it('maps all fields correctly', () => {
    const dto = mapTweetToObservation(makeTweet(), KEY, 3);
    expect(dto.platform).toBe('x_twitter');
    expect(dto.platform_post_id).toBe(hmacHex('123', KEY));
    expect(dto.dp_epsilon).toBe(0.5);
    expect(dto.text_hash).toBe(sha256Hex('hello world'));
    expect(dto.text_excerpt).toBe('hello world');
    expect(dto.likes).toBe(10);
  });

  it('omits text_excerpt for tier 2', () => {
    const dto = mapTweetToObservation(makeTweet(), KEY, 2);
    expect(dto.text_excerpt).toBeUndefined();
  });

  it('hashes URLs and reply_to_id', () => {
    const dto = mapTweetToObservation(
      makeTweet({ urls: ['https://example.com'], obsType: 'reply', inReplyToStatusId: '999' }),
      KEY,
      3
    );
    expect(dto.urls![0]).toBe(hmacHex('https://example.com', KEY));
    expect(dto.reply_to_id).toBe(hmacHex('999', KEY));
    expect(dto.has_url).toBe(true);
  });

  it('maps promoted tweets with ad context', () => {
    const dto = mapTweetToObservation(
      makeTweet({
        isPromoted: true,
        promotedMetadata: { advertiser_id: '12345', impression_id: 'abc' },
        adjacentAboveId: '111',
        adjacentBelowId: '222',
      }),
      KEY,
      3
    );
    expect(dto.platform_data).toBeDefined();
    expect(dto.platform_data!.is_promoted).toBe(true);
    expect(dto.platform_data!.promoted_metadata).toEqual({
      advertiser_id: '12345',
      impression_id: 'abc',
    });
    expect(dto.platform_data!.adjacent_above_id).toBe(hmacHex('111', KEY));
    expect(dto.platform_data!.adjacent_below_id).toBe(hmacHex('222', KEY));
  });

  it('does not set platform_data for non-promoted tweets without adjacency', () => {
    const dto = mapTweetToObservation(makeTweet(), KEY, 3);
    expect(dto.platform_data).toBeUndefined();
  });

  it('parses dates to ISO 8601', () => {
    const dto = mapTweetToObservation(makeTweet(), KEY, 3);
    expect(dto.observed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(dto.account_creation_date).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
