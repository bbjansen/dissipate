import { describe, it, expect, vi, beforeEach } from 'vitest';

import type { StoredObservation } from '../../../src/modules/observations/types';
import { enqueueUpload } from '../../../src/modules/observations/upload';

const AUTHOR_HASH = 'a'.repeat(64);
const POST_HASH = 'b'.repeat(64);
const TEXT_HASH = 'c'.repeat(64);

function makeStored(overrides: Partial<StoredObservation> = {}): StoredObservation {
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
    likes: 10,
    reposts: 2,
    replies: 1,
    quotes: 0,
    views: 500,
    bookmarks: 0,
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
    session_id: 'upload-test-session',
    ...overrides,
  };
}

describe('enqueueUpload', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sends an ENQUEUE_UPLOAD message via chrome.runtime.sendMessage', () => {
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    const obs = [makeStored()];
    enqueueUpload(obs);

    expect(sendSpy).toHaveBeenCalledOnce();
    const firstCall = sendSpy.mock.calls[0] as unknown as [
      { type: string; payload: { batch: unknown[] } },
    ];
    const [msg] = firstCall;
    expect(msg?.type).toBe('ENQUEUE_UPLOAD');
    expect(msg?.payload.batch).toHaveLength(1);
  });

  it('does nothing when passed an empty array', () => {
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    enqueueUpload([]);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('includes all observations in the payload', () => {
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    const obs = [
      makeStored({ platform_post_id: 'b'.repeat(64) }),
      makeStored({ platform_post_id: '2'.repeat(64) }),
      makeStored({ platform_post_id: '3'.repeat(64) }),
    ];
    enqueueUpload(obs);

    const firstCall = sendSpy.mock.calls[0] as unknown as [{ payload: { batch: unknown[] } }];
    const [msg] = firstCall;
    expect(msg?.payload.batch).toHaveLength(3);
  });

  it('silently handles errors from chrome.runtime.sendMessage', () => {
    vi.spyOn(chrome.runtime, 'sendMessage').mockImplementation(() => {
      throw new Error('Extension context invalidated');
    });
    // Should not throw
    expect(() => enqueueUpload([makeStored()])).not.toThrow();
  });
});
