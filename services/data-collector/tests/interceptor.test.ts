import { describe, it, expect } from 'vitest';
import { matchEndpoint } from '../src/browser/interceptor.js';

describe('matchEndpoint', () => {
  it('matches SearchTimeline', () => {
    expect(matchEndpoint('https://x.com/i/api/graphql/abc/SearchTimeline?v=1')!.endpoint).toBe(
      'SearchTimeline'
    );
  });

  it('matches UserTweets', () => {
    expect(matchEndpoint('https://x.com/i/api/graphql/def/UserTweets?v=1')!.endpoint).toBe(
      'UserTweets'
    );
  });

  it('matches HomeTimeline', () => {
    expect(matchEndpoint('https://x.com/i/api/graphql/ghi/HomeTimeline?v=1')!.endpoint).toBe(
      'HomeTimeline'
    );
  });

  it('matches TweetDetail', () => {
    expect(matchEndpoint('https://x.com/i/api/graphql/jkl/TweetDetail?v=1')!.endpoint).toBe(
      'TweetDetail'
    );
  });

  it('handles twitter.com domain', () => {
    expect(
      matchEndpoint('https://twitter.com/i/api/graphql/abc/SearchTimeline?v=1')!.endpoint
    ).toBe('SearchTimeline');
  });

  it('returns null for non-matching URLs', () => {
    expect(matchEndpoint('https://x.com/home')).toBeNull();
    expect(matchEndpoint('https://x.com/i/api/graphql/abc/Unknown')).toBeNull();
  });

  it('matches Followers', () => {
    expect(matchEndpoint('https://x.com/i/api/graphql/abc/Followers?v=1')!.endpoint).toBe(
      'Followers'
    );
  });

  it('matches Following', () => {
    expect(matchEndpoint('https://x.com/i/api/graphql/def/Following?v=1')!.endpoint).toBe(
      'Following'
    );
  });
});
