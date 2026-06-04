import { describe, it, expect, vi, beforeEach } from 'vitest';

import { ObservationCollector } from '../../../src/modules/observations/collector';
import type { RawObservation } from '../../../src/modules/observations/types';
import type { PlatformAdapter } from '../../../src/platform/platform.contract';

function makeAdapter(overrides: Partial<PlatformAdapter> = {}): PlatformAdapter {
  return {
    platform: 'x_twitter',
    getFeedObserverConfig: () => ({ childList: true, subtree: true }),
    extractObservation: () => null,
    getSelectors: () => ({
      platform: 'x_twitter',
      version: 1,
      feed_container: '#obs-feed',
      post_item: '.post',
      author_handle: '.author',
      timestamp: 'time',
      text_body: '.text',
      like_count: '.likes',
      repost_count: '.reposts',
      reply_count: '.replies',
    }),
    updateSelectors: vi.fn(),
    validateSelectors: () => ({
      platform: 'x_twitter',
      selector_version: 1,
      feed_found: true,
      posts_found_count: 0,
      fields_matched: {},
      first_failure: null,
      validated_at: new Date().toISOString(),
    }),
    ...overrides,
  };
}

function makeObs(partial: Partial<RawObservation> = {}): RawObservation {
  return {
    platform: 'x_twitter',
    platform_post_id: 'obs-post-123',
    platform_author_id: 'alice',
    observed_at: new Date().toISOString(),
    obs_type: 'post',
    raw_text: 'hello world',
    text_length: 11,
    likes: 0,
    reposts: 0,
    replies: 0,
    quotes: 0,
    views: 0,
    bookmarks: 0,
    hashtags: [],
    urls: [],
    media_count: 0,
    has_url: false,
    has_media: false,
    cascade_depth: 0,
    collector_session_id: '',
    ...partial,
  };
}

async function flushMutations(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('ObservationCollector (modules/observations/collector)', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    const feed = document.createElement('div');
    feed.id = 'obs-feed';
    const post = document.createElement('div');
    post.className = 'post';
    feed.appendChild(post);
    document.body.appendChild(feed);
  });

  it('does not send OBSERVATION_BATCH when extractObservation returns null', async () => {
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    const adapter = makeAdapter({ extractObservation: () => null });
    const collector = new ObservationCollector({
      adapter,
      sessionId: 'test-session',
      dedupeWindowMs: 5000,
      batchMaxSize: 10,
      batchFlushIntervalMs: 100,
    });
    collector.start();

    const node = document.createElement('div');
    document.getElementById('obs-feed')!.appendChild(node);
    await flushMutations();

    expect(sendSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'OBSERVATION_BATCH' })
    );
    collector.stop();
  });

  it('deduplicates observations with the same post_id within dedupeWindowMs', async () => {
    const obs = makeObs({ platform_post_id: 'dup-post-456' });
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    let callCount = 0;
    const adapter = makeAdapter({
      extractObservation: () => {
        callCount++;
        return callCount <= 2 ? obs : null;
      },
    });
    const collector = new ObservationCollector({
      adapter,
      sessionId: 'test-session',
      dedupeWindowMs: 60_000,
      batchMaxSize: 1,
      batchFlushIntervalMs: 100,
    });
    collector.start();

    for (let i = 0; i < 2; i++) {
      document.getElementById('obs-feed')!.appendChild(document.createElement('div'));
    }
    await flushMutations();

    const batchCalls = sendSpy.mock.calls.filter(
      ([msg]) => (msg as unknown as { type: string }).type === 'OBSERVATION_BATCH'
    );
    expect(batchCalls.length).toBe(1);
    collector.stop();
  });

  it('stamps collector_session_id onto each observation', async () => {
    const obs = makeObs({ platform_post_id: 'stamped-post-789' });
    const captured: RawObservation[] = [];
    const adapter = makeAdapter({ extractObservation: () => obs });
    vi.spyOn(chrome.runtime, 'sendMessage').mockImplementation(async (msg: unknown) => {
      const envelope = msg as { type: string; payload: RawObservation[] };
      if (envelope.type === 'OBSERVATION_BATCH') captured.push(...envelope.payload);
    });

    const collector = new ObservationCollector({
      adapter,
      sessionId: 'stamped-session',
      dedupeWindowMs: 5000,
      batchMaxSize: 1,
      batchFlushIntervalMs: 100,
    });
    collector.start();
    document.getElementById('obs-feed')!.appendChild(document.createElement('div'));
    await flushMutations();

    expect(captured[0]?.collector_session_id).toBe('stamped-session');
    collector.stop();
  });

  it('flushes when batch reaches batchMaxSize', async () => {
    let count = 0;
    const posts = ['post-a', 'post-b', 'post-c'];
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    const adapter = makeAdapter({
      extractObservation: () => makeObs({ platform_post_id: posts[count++ % posts.length]! }),
    });
    const collector = new ObservationCollector({
      adapter,
      sessionId: 'flush-session',
      dedupeWindowMs: 0,
      batchMaxSize: 3,
      batchFlushIntervalMs: 100_000,
    });
    collector.start();

    // Add 3 distinct nodes — each extracts a different post
    for (let i = 0; i < 3; i++) {
      document.getElementById('obs-feed')!.appendChild(document.createElement('div'));
    }
    await flushMutations();

    const batchCalls = sendSpy.mock.calls.filter(
      ([msg]) => (msg as unknown as { type: string }).type === 'OBSERVATION_BATCH'
    );
    expect(batchCalls.length).toBeGreaterThanOrEqual(1);
    collector.stop();
  });
});
