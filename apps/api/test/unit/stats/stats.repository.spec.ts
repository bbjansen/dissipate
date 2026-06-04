/* eslint-disable @typescript-eslint/no-unused-vars -- TODO: pre-existing Drizzle-style spec; re-author for TypeORM (analogue of D §11.6 x-auth re-author). Out of D1 N1-N5/R1-R4 punch-list scope. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsRepository } from '../../../src/app/modules/stats/stats.repository';
import { DRIZZLE_CONNECTION } from '@dissipate/persistence/database/tokens';

const mockExecute = vi.fn();

const mockDb = {
  execute: mockExecute,
};

describe('StatsRepository', () => {
  let repo: StatsRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new StatsRepository(mockDb as any);
  });

  it('getOverview executes SQL and returns row', async () => {
    const overview = {
      observations: 1200,
      accounts: 340,
      edges: 890,
      active_collectors: 12,
      alerts_24h: 5,
    };
    mockExecute.mockResolvedValue({ rows: [overview] });

    const result = await repo.getOverview();

    expect(mockExecute).toHaveBeenCalledOnce();
    expect(result).toEqual(overview);
  });

  it('getThroughput executes SQL and returns rows', async () => {
    const rows = [
      { bucket: '2026-05-18T10:00:00Z', count: 42 },
      { bucket: '2026-05-18T09:00:00Z', count: 38 },
    ];
    mockExecute.mockResolvedValue({ rows });

    const result = await repo.getThroughput();

    expect(mockExecute).toHaveBeenCalledOnce();
    expect(result).toEqual(rows);
  });

  it('getScoreDistribution executes SQL and returns rows', async () => {
    const rows = [
      { bucket: 0.0, count: 100 },
      { bucket: 0.1, count: 200 },
    ];
    mockExecute.mockResolvedValue({ rows });

    const result = await repo.getScoreDistribution();

    expect(mockExecute).toHaveBeenCalledOnce();
    expect(result).toEqual(rows);
  });

  it('getOverview includes open_campaigns field', async () => {
    const overview = {
      observations: 1200,
      accounts: 340,
      edges: 890,
      active_collectors: 12,
      alerts_24h: 5,
      open_campaigns: 7,
    };
    mockExecute.mockResolvedValue({ rows: [overview] });

    const result = await repo.getOverview();

    expect(result).toHaveProperty('open_campaigns');
    expect(result.open_campaigns).toBe(7);
  });

  it('getCollectorHealth executes SQL and returns rows', async () => {
    const rows = [
      { trust_tier: 'verified', count: 8, avg_trust_score: 0.92 },
      { trust_tier: 'unverified', count: 3, avg_trust_score: 0.45 },
    ];
    mockExecute.mockResolvedValue({ rows });

    const result = await repo.getCollectorHealth();

    expect(mockExecute).toHaveBeenCalled();
    expect(result).toEqual(rows);
  });

  it('refreshMaterializedViews executes two REFRESH statements', async () => {
    mockExecute.mockResolvedValue(undefined);

    await repo.refreshMaterializedViews();

    expect(mockExecute).toHaveBeenCalledTimes(2);
  });
});
