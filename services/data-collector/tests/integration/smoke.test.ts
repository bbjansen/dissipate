import { describe, it, expect, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTweetsFromResponse } from '../../src/parser/tweet.parser.js';
import { mapTweetToObservation } from '../../src/pipeline/mapper.js';
import { generateHmacKey } from '../../src/pipeline/pseudonymizer.js';
import { Uploader } from '../../src/pipeline/uploader.js';
import { Deduplicator } from '../../src/collector.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('integration: full pipeline smoke test', () => {
  it('parses, maps, pseudonymizes, and uploads', async () => {
    const fixturePath = join(__dirname, '../fixtures/search-timeline.json');
    if (!existsSync(fixturePath)) return;

    const fixture = JSON.parse(readFileSync(fixturePath, 'utf-8'));
    const tweets = parseTweetsFromResponse(fixture, 'SearchTimeline');
    expect(tweets.length).toBeGreaterThan(0);

    const dedup = new Deduplicator();
    const newTweets = tweets.filter((t) => dedup.isNew(t.restId));
    expect(newTweets.length).toBe(tweets.length);
    expect(tweets.filter((t) => dedup.isNew(t.restId)).length).toBe(0);

    const hmacKey = generateHmacKey();
    const observations = newTweets.map((t) => mapTweetToObservation(t, hmacKey, 3));

    for (const obs of observations) {
      expect(obs.platform).toBe('x_twitter');
      expect(obs.platform_post_id).toMatch(/^[0-9a-f]{64}$/);
      expect(obs.dp_epsilon).toBe(0.5);
    }

    const mockFetch = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        status: 202,
        json: () => Promise.resolve({ accepted: observations.length }),
      });
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: mockFetch,
    });
    await uploader.upload(observations);

    expect(mockFetch).toHaveBeenCalled();
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.tier).toBe(3);
    expect(body.extension_version).toBe('data-collector/0.1.0');
  });
});
