import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsRepository } from '../../../src/app/modules/stats/stats.repository';
import type { DataSource } from 'typeorm';

/**
 * Re-authored for the TypeORM-era StatsRepository (sub-project B).
 *
 * The pre-refactor spec mocked Drizzle's `db.execute()`; the current
 * implementation calls `dataSource.query(sql)` and returns the raw row
 * array unchanged. The mocks below model that exact surface.
 */
describe('StatsRepository', () => {
  let mockQuery: ReturnType<typeof vi.fn>;
  let repo: StatsRepository;

  beforeEach(() => {
    mockQuery = vi.fn();
    repo = new StatsRepository({ query: mockQuery } as unknown as DataSource);
  });

  it('getOverview returns the first row from the count aggregation query', async () => {
    const overview = {
      observations: 1200,
      accounts: 340,
      edges: 890,
      active_collectors: 12,
      alerts_24h: 5,
      open_campaigns: 7,
    };
    mockQuery.mockResolvedValue([overview]);

    const result = await repo.getOverview();

    expect(mockQuery).toHaveBeenCalledOnce();
    expect(result).toEqual(overview);
  });

  it('getThroughput returns the row set unchanged', async () => {
    const rows = [
      { bucket: '2026-05-18T10:00:00Z', count: 42 },
      { bucket: '2026-05-18T09:00:00Z', count: 38 },
    ];
    mockQuery.mockResolvedValue(rows);

    const result = await repo.getThroughput();

    expect(result).toEqual(rows);
  });

  it('getScoreDistribution returns the row set unchanged', async () => {
    const rows = [
      { bucket: 0.0, count: 100 },
      { bucket: 0.1, count: 200 },
    ];
    mockQuery.mockResolvedValue(rows);

    const result = await repo.getScoreDistribution();

    expect(result).toEqual(rows);
  });

  it('getCollectorHealth returns the per-tier row set unchanged', async () => {
    const rows = [
      { trust_tier: 'verified', count: 8, avg_trust_score: 0.92 },
      { trust_tier: 'unverified', count: 3, avg_trust_score: 0.45 },
    ];
    mockQuery.mockResolvedValue(rows);

    const result = await repo.getCollectorHealth();

    expect(result).toEqual(rows);
  });

  it('refreshMaterializedViews issues a REFRESH statement per materialized view', async () => {
    mockQuery.mockResolvedValue(undefined);

    await repo.refreshMaterializedViews();

    // mv_throughput_hourly + mv_score_distribution + mv_llm_daily_costs
    expect(mockQuery).toHaveBeenCalledTimes(3);
    const issued = mockQuery.mock.calls.map(([sql]) => sql as string).join('\n');
    expect(issued).toContain('mv_throughput_hourly');
    expect(issued).toContain('mv_score_distribution');
    expect(issued).toContain('mv_llm_daily_costs');
  });
});
