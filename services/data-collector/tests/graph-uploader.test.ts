import { describe, it, expect, vi } from 'vitest';
import { GraphUploader, type GraphSyncResultDto } from '../src/pipeline/graph-uploader.js';

function mockFetch(status: number, body: unknown = {}) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

const baseResult: GraphSyncResultDto = {
  user_id: '550e8400-e29b-41d4-a716-446655440000',
  platform: 'x_twitter',
  handle: 'testhandle',
  accounts: [
    {
      rest_id: '123456789',
      screen_name: 'user1',
      followers_count: 5000,
      friends_count: 200,
      created_at: 'Mon Jan 01 00:00:00 +0000 2020',
      relationship: 'followed_by',
    },
  ],
};

describe('GraphUploader', () => {
  it('sends graph results to the API', async () => {
    const fetchFn = mockFetch(201);
    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
    });

    await uploader.upload(baseResult);

    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, opts] = fetchFn.mock.calls[0];
    expect(url).toBe('http://localhost:3000/v1/radar/scan/results');
    expect(opts.method).toBe('POST');
    expect(opts.headers['Content-Type']).toBe('application/json');
    expect(opts.headers['X-API-Key']).toBe('a'.repeat(64));

    const body = JSON.parse(opts.body);
    expect(body.user_id).toBe(baseResult.user_id);
    expect(body.accounts).toHaveLength(1);
  });

  it('retries on 500 errors', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, text: () => Promise.resolve('fail') })
      .mockResolvedValueOnce({ ok: true, status: 201, text: () => Promise.resolve('{}') });

    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    await uploader.upload(baseResult);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('throws on 4xx without retry', async () => {
    const fetchFn = mockFetch(403);
    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
    });

    await expect(uploader.upload(baseResult)).rejects.toThrow('API 403');
  });

  it('retries on 429', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, text: () => Promise.resolve('rate limit') })
      .mockResolvedValueOnce({ ok: true, status: 201, text: () => Promise.resolve('{}') });

    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    await uploader.upload(baseResult);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
