import { describe, it, expect, vi } from 'vitest';
import {
  GraphSyncJobHandler,
  type GraphSyncJob,
} from '../../src/graph-sync-consumer.js';
import { parseGraphAccountsFromResponse } from '../../src/parser/graph.parser.js';
import { GraphSyncStrategy } from '../../src/strategies/graph-sync.strategy.js';
import {
  GraphUploader,
  type GraphSyncResultDto,
} from '../../src/pipeline/graph-uploader.js';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TimingConfig } from '../../src/config/config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  const path = join(__dirname, '..', 'fixtures', name);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

const timing: TimingConfig = {
  scrollDelayMs: [10, 20],
  navigationDelayMs: [10, 20],
  profileRotationMin: 30,
  sessionMaxMin: 120,
  cooldownMin: 10,
  idleTimeoutMs: 1000,
};

describe('Graph Sync Integration', () => {
  it('parses both fixture types and produces valid combined payload', () => {
    const followersData = loadFixture('followers-timeline.json');
    const followingData = loadFixture('following-timeline.json');
    if (!followersData || !followingData) return;

    const followers = parseGraphAccountsFromResponse(
      followersData,
      'FollowersTimeline',
    );
    const following = parseGraphAccountsFromResponse(
      followingData,
      'FollowingTimeline',
    );

    expect(followers.length).toBeGreaterThan(0);
    expect(following.length).toBeGreaterThan(0);

    // Simulate what the consumer does -- build the result DTO
    const accounts = [
      ...followers.map((a) => ({
        rest_id: a.restId,
        screen_name: a.screenName,
        followers_count: a.followersCount,
        friends_count: a.friendsCount,
        created_at: a.createdAt,
        relationship: 'followed_by' as const,
      })),
      ...following.map((a) => ({
        rest_id: a.restId,
        screen_name: a.screenName,
        followers_count: a.followersCount,
        friends_count: a.friendsCount,
        created_at: a.createdAt,
        relationship: 'follows' as const,
      })),
    ];

    const result: GraphSyncResultDto = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      accounts,
    };

    expect(result.accounts.length).toBe(followers.length + following.length);
    expect(result.accounts.every((a) => a.rest_id)).toBe(true);
    expect(
      result.accounts.every((a) =>
        ['follows', 'followed_by'].includes(a.relationship),
      ),
    ).toBe(true);
  });

  it('strategy builds correct follower and following URLs', () => {
    const strategy = new GraphSyncStrategy('testhandle', 20, timing);
    const urls = strategy.buildGraphUrls();
    expect(urls).toEqual([
      'https://x.com/testhandle/followers',
      'https://x.com/testhandle/following',
    ]);
  });

  it('job validator accepts valid payloads and rejects invalid ones', () => {
    const validJob: GraphSyncJob = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      tier: 2,
      priority: 1,
    };
    expect(GraphSyncJobHandler.validateJob(validJob)).toBe(true);
    expect(GraphSyncJobHandler.validateJob({})).toBe(false);
    expect(GraphSyncJobHandler.validateJob(null)).toBe(false);
  });

  it('uploader sends correctly shaped request to API', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: () => Promise.resolve('{}'),
    });

    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
    });

    const result: GraphSyncResultDto = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      accounts: [
        {
          rest_id: 'hashed_id_abc',
          screen_name: 'user1',
          followers_count: 100,
          friends_count: 50,
          created_at: 'Mon Jan 01 00:00:00 +0000 2020',
          relationship: 'followed_by',
        },
      ],
    };

    await uploader.upload(result);

    const [url, opts] = fetchFn.mock.calls[0];
    expect(url).toContain('/v1/shield/graph-sync/results');
    expect(opts.method).toBe('POST');

    const body = JSON.parse(opts.body);
    expect(body.user_id).toBe(result.user_id);
    expect(body.accounts).toHaveLength(1);
    expect(body.accounts[0].relationship).toBe('followed_by');
  });
});
