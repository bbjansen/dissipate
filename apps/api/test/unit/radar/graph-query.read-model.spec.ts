import { describe, expect, it, vi } from 'vitest';
import { GraphQueryReadModel } from '../../../src/app/modules/radar/graph-query.read-model';

function buildDs(overrides: { query?: any; findOne?: any; count?: any; find?: any } = {}) {
  const repo = {
    count: vi.fn(overrides.count ?? (async () => 0)),
    findOne: vi.fn(overrides.findOne ?? (async () => null)),
    find: vi.fn(overrides.find ?? (async () => [])),
  };
  const ds = {
    getRepository: vi.fn(() => repo),
    query: vi.fn(overrides.query ?? (async () => [])),
  };
  return { ds, repo };
}

describe('GraphQueryReadModel', () => {
  it('getGraphSummary returns followers/following from count + flagged from SQL', async () => {
    const { ds, repo } = buildDs({ query: async () => [{ count: '7' }] });
    repo.count.mockResolvedValueOnce(10).mockResolvedValueOnce(5);
    const model = new GraphQueryReadModel(ds as never);
    const result = await model.getGraphSummary('u-1');
    expect(result).toEqual({ followers_count: 10, following_count: 5, flagged_count: 7 });
  });

  it('getFlaggedAccounts maps numeric scores and defaults campaign_ids', async () => {
    const { ds } = buildDs({
      query: async () => [
        {
          target_author_id: 'a-1',
          screen_name: 'me',
          relationship: 'follows',
          automation_score: '0.9',
          coordination_score: null,
          campaign_ids: null,
          discovered_at: '2026-01-01T00:00:00Z',
        },
      ],
    });
    const model = new GraphQueryReadModel(ds as never);
    const rows = await model.getFlaggedAccounts('u-1');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.automation_score).toBe(0.9);
    expect(rows[0]!.coordination_score).toBeNull();
    expect(rows[0]!.campaign_ids).toEqual([]);
  });

  it('getGlobalThreats forwards the limit and parses numeric scores', async () => {
    const { ds } = buildDs({
      query: async () => [
        {
          target_author_id: 'a-1',
          screen_name: 'me',
          automation_score: '0.95',
          coordination_score: '0.6',
          campaign_ids: [],
          discovered_at: '2026-01-01T00:00:00Z',
        },
      ],
    });
    const model = new GraphQueryReadModel(ds as never);
    const rows = await model.getGlobalThreats(50);
    expect(rows[0]!.automation_score).toBe(0.95);
    const args = ds.query.mock.calls[0]![1];
    expect(args).toEqual([50]);
  });

  it('getScanCoverage computes the pct from profile totals + scanned counts', async () => {
    const { ds, repo } = buildDs({
      findOne: async () => ({ x_followers_count: 100, x_following_count: 50 }),
    });
    repo.count.mockResolvedValueOnce(40).mockResolvedValueOnce(10);
    const model = new GraphQueryReadModel(ds as never);
    const result = await model.getScanCoverage('u-1');
    expect(result.scanned_count).toBe(50);
    expect(result.total_network_size).toBe(150);
    expect(result.scan_coverage_pct).toBeCloseTo(33.3, 1);
  });

  it('getUsersWithTarget returns the user_id projection list', async () => {
    const { ds, repo } = buildDs({ find: async () => [{ user_id: 'u-1' }, { user_id: 'u-2' }] });
    const model = new GraphQueryReadModel(ds as never);
    const ids = await model.getUsersWithTarget('a-1');
    expect(ids).toEqual(['u-1', 'u-2']);
    expect(repo.find).toHaveBeenCalledWith({
      where: { target_author_id: 'a-1' },
      select: ['user_id'],
    });
  });
});
