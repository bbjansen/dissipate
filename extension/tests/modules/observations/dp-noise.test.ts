import { describe, it, expect } from 'vitest';

import { applyEngagementNoise } from '../../../src/modules/observations/dp-noise';
import type { StoredObservation } from '../../../src/modules/observations/types';

const AUTHOR_HASH = 'a'.repeat(64);
const POST_HASH = 'b'.repeat(64);
const TEXT_HASH = 'c'.repeat(64);

function makeObs(overrides: Partial<StoredObservation> = {}): StoredObservation {
  return {
    platform: 'x_twitter',
    platform_post_id: POST_HASH,
    platform_author_id: AUTHOR_HASH,
    observed_at: new Date().toISOString(),
    obs_type: 'post',
    text_hash: TEXT_HASH,
    text_length: 42,
    text_excerpt: null,
    language: null,
    dp_epsilon: 1.0,
    likes: 100,
    reposts: 50,
    replies: 20,
    quotes: 10,
    views: 5000,
    bookmarks: 8,
    has_url: false,
    has_media: false,
    media_count: 0,
    hashtags: [],
    urls: [],
    cascade_depth: 0,
    reply_to_id: null,
    repost_of_id: null,
    conversation_id: null,
    source_app: null,
    possibly_sensitive: null,
    media_keys: [],
    media_urls: [],
    account_creation_date: null,
    followers: null,
    following: null,
    location: null,
    bot_score: null,
    session_id: 'test-session',
    ...overrides,
  };
}

describe('applyEngagementNoise', () => {
  it('returns a new object, not the same reference', () => {
    const obs = makeObs();
    const noised = applyEngagementNoise(obs, 0.5);
    expect(noised).not.toBe(obs);
  });

  it('preserves non-engagement fields unchanged', () => {
    const obs = makeObs();
    const noised = applyEngagementNoise(obs, 0.5);
    expect(noised.platform_post_id).toBe(obs.platform_post_id);
    expect(noised.platform_author_id).toBe(obs.platform_author_id);
    expect(noised.text_hash).toBe(obs.text_hash);
    expect(noised.platform).toBe(obs.platform);
    expect(noised.session_id).toBe(obs.session_id);
  });

  it('produces non-negative integer counts', () => {
    const obs = makeObs({ likes: 0, reposts: 0, replies: 0, quotes: 0, views: 0, bookmarks: 0 });
    for (let i = 0; i < 100; i++) {
      const noised = applyEngagementNoise(obs, 0.5);
      expect(noised.likes).toBeGreaterThanOrEqual(0);
      expect(noised.reposts).toBeGreaterThanOrEqual(0);
      expect(noised.replies).toBeGreaterThanOrEqual(0);
      expect(noised.quotes).toBeGreaterThanOrEqual(0);
      expect(noised.views).toBeGreaterThanOrEqual(0);
      expect(noised.bookmarks).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(noised.likes)).toBe(true);
      expect(Number.isInteger(noised.reposts)).toBe(true);
    }
  });

  it('noised values are finite numbers', () => {
    const obs = makeObs();
    for (let i = 0; i < 50; i++) {
      const noised = applyEngagementNoise(obs, 0.5);
      expect(Number.isFinite(noised.likes)).toBe(true);
      expect(Number.isFinite(noised.views)).toBe(true);
    }
  });

  it('adds noise (not always identical to original across many samples)', () => {
    const obs = makeObs({ likes: 500 });
    const noisedValues = new Set<number>();
    for (let i = 0; i < 50; i++) {
      noisedValues.add(applyEngagementNoise(obs, 0.5).likes);
    }
    // With 50 samples and epsilon=0.5, we expect at least a few distinct values
    expect(noisedValues.size).toBeGreaterThan(1);
  });
});
