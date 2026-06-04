import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Uploader } from '../src/pipeline/uploader.js';
import type { ObservationItemDto } from '../src/pipeline/mapper.js';

function makeDto(): ObservationItemDto {
  return {
    platform: 'x_twitter',
    platform_post_id: 'a'.repeat(64),
    platform_author_id: 'b'.repeat(64),
    observed_at: '2025-05-19T12:00:00.000Z',
    obs_type: 'post',
    dp_epsilon: 0.5,
    text_hash: 'c'.repeat(64),
    text_length: 100,
    language: 'en',
    likes: 10,
    reposts: 5,
    replies: 2,
    quotes: 1,
    views: 1000,
    bookmarks: 0,
    hashtags: [],
    has_url: false,
    has_media: false,
    media_count: 0,
    possibly_sensitive: false,
    followers: 100,
    following: 50,
    source_app: 'Web',
  };
}

describe('Uploader', () => {
  let mockFetch: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    mockFetch = vi
      .fn()
      .mockResolvedValue({ ok: true, status: 202, json: () => Promise.resolve({ accepted: 1 }) });
  });

  it('sends correct headers and body', async () => {
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: mockFetch,
    });
    await uploader.upload([makeDto()]);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:3000/v1/observations/batch');
    expect(init.headers['X-API-Key']).toBe('x'.repeat(64));
    expect(JSON.parse(init.body).extension_version).toBe('data-collector/0.1.0');
  });

  it('batches by batchSize', async () => {
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 3,
      fetchFn: mockFetch,
    });
    await uploader.upload(Array.from({ length: 7 }, makeDto));
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('retries on 429', async () => {
    let c = 0;
    const retryFetch = vi.fn().mockImplementation(() => {
      c++;
      if (c <= 2)
        return Promise.resolve({ ok: false, status: 429, text: () => Promise.resolve('') });
      return Promise.resolve({ ok: true, status: 202, json: () => Promise.resolve({}) });
    });
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: retryFetch,
      maxRetries: 3,
      baseRetryDelayMs: 10,
    });
    await uploader.upload([makeDto()]);
    expect(retryFetch).toHaveBeenCalledTimes(3);
  });

  it('does not retry on 400', async () => {
    const failFetch = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 400, text: () => Promise.resolve('Bad') });
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: failFetch,
      maxRetries: 3,
      baseRetryDelayMs: 10,
    });
    await expect(uploader.upload([makeDto()])).rejects.toThrow(/400/);
    expect(failFetch).toHaveBeenCalledOnce();
  });
});
