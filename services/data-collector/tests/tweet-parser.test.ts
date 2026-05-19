import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTweetsFromResponse } from '../src/parser/tweet.parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  const path = join(__dirname, 'fixtures', name);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

describe('parseTweetsFromResponse', () => {
  it('extracts tweets from SearchTimeline', () => {
    const data = loadFixture('search-timeline.json');
    if (!data) return; // Skip if no fixture
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');
    expect(tweets.length).toBeGreaterThan(0);
    const first = tweets[0];
    expect(first.restId).toBeTruthy();
    expect(first.authorRestId).toBeTruthy();
    expect(first.fullText).toBeTruthy();
    expect(first.createdAt).toBeTruthy();
    expect(typeof first.favoriteCount).toBe('number');
  });

  it('extracts author metadata from core (2025+ API)', () => {
    const data = loadFixture('search-timeline.json');
    if (!data) return;
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');
    const withScreenName = tweets.filter((t) => t.authorScreenName);
    expect(withScreenName.length).toBeGreaterThan(0);
  });

  it('extracts tweets from HomeTimeline', () => {
    const data = loadFixture('home-timeline.json');
    if (!data) return;
    const tweets = parseTweetsFromResponse(data, 'HomeTimeline');
    expect(tweets.length).toBeGreaterThan(0);
  });

  it('extracts tweets from TweetDetail', () => {
    const data = loadFixture('tweet-detail.json');
    if (!data) return;
    const tweets = parseTweetsFromResponse(data, 'TweetDetail');
    expect(tweets.length).toBeGreaterThan(0);
  });

  it('deduplicates by restId', () => {
    const data = loadFixture('search-timeline.json');
    if (!data) return;
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');
    const ids = tweets.map((t) => t.restId);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('returns empty for empty response', () => {
    expect(parseTweetsFromResponse({}, 'SearchTimeline')).toEqual([]);
    expect(parseTweetsFromResponse(null, 'SearchTimeline')).toEqual([]);
  });
});
