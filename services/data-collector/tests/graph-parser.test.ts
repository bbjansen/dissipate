import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseGraphAccountsFromResponse,
  extractBottomCursor,
  type GraphEndpoint,
} from '../src/parser/graph.parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  const path = join(__dirname, 'fixtures', name);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

describe('parseGraphAccountsFromResponse', () => {
  it('extracts accounts from FollowersTimeline', () => {
    const data = loadFixture('followers-timeline.json');
    if (!data) return;
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    expect(accounts.length).toBe(2);

    const first = accounts[0];
    expect(first.restId).toBe('123456789');
    expect(first.screenName).toBe('testuser1');
    expect(first.followersCount).toBe(5000);
    expect(first.friendsCount).toBe(200);
    expect(first.createdAt).toBeTruthy();
  });

  it('extracts accounts from FollowingTimeline', () => {
    const data = loadFixture('following-timeline.json');
    if (!data) return;
    const accounts = parseGraphAccountsFromResponse(data, 'FollowingTimeline');
    expect(accounts.length).toBe(1);

    const first = accounts[0];
    expect(first.restId).toBe('111222333');
    expect(first.screenName).toBe('followeduser1');
    expect(first.followersCount).toBe(25000);
  });

  it('deduplicates by restId', () => {
    const data = loadFixture('followers-timeline.json');
    if (!data) return;
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    const ids = accounts.map((a) => a.restId);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('returns empty for empty response', () => {
    expect(parseGraphAccountsFromResponse({}, 'FollowersTimeline')).toEqual([]);
    expect(parseGraphAccountsFromResponse(null, 'FollowersTimeline')).toEqual([]);
  });

  it('skips entries that are not User type', () => {
    const data = {
      data: {
        user: {
          result: {
            timeline: {
              timeline: {
                instructions: [
                  {
                    type: 'TimelineAddEntries',
                    entries: [
                      {
                        entryId: 'cursor-bottom-0',
                        content: {
                          entryType: 'TimelineTimelineCursor',
                          value: 'abc',
                          cursorType: 'Bottom',
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },
    };
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    expect(accounts).toEqual([]);
  });

  it('skips entries with missing rest_id', () => {
    const data = {
      data: {
        user: {
          result: {
            timeline: {
              timeline: {
                instructions: [
                  {
                    type: 'TimelineAddEntries',
                    entries: [
                      {
                        entryId: 'user-bad',
                        content: {
                          entryType: 'TimelineTimelineItem',
                          itemContent: {
                            itemType: 'TimelineUser',
                            user_results: {
                              result: {
                                __typename: 'User',
                                legacy: { screen_name: 'norestid' },
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },
    };
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    expect(accounts).toEqual([]);
  });
});

describe('extractBottomCursor', () => {
  it('extracts cursor from FollowersTimeline', () => {
    const data = loadFixture('followers-timeline.json');
    if (!data) return;
    const cursor = extractBottomCursor(data, 'FollowersTimeline');
    expect(cursor).toBe('cursor_bottom_value_abc123');
  });

  it('extracts cursor from FollowingTimeline', () => {
    const data = loadFixture('following-timeline.json');
    if (!data) return;
    const cursor = extractBottomCursor(data, 'FollowingTimeline');
    expect(cursor).toBe('cursor_bottom_value_def456');
  });

  it('returns null for empty response', () => {
    expect(extractBottomCursor({}, 'FollowersTimeline')).toBeNull();
  });
});
