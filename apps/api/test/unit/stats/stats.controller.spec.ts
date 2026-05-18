import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsController } from '../../../src/app/modules/stats/stats.controller';

const mockRepo = {
  getOverview: vi.fn(),
  getThroughput: vi.fn(),
  getScoreDistribution: vi.fn(),
  getCollectorHealth: vi.fn(),
};

describe('StatsController', () => {
  let controller: StatsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new StatsController(mockRepo as any);
  });

  it('getOverview delegates to repo.getOverview', async () => {
    const overview = {
      observations: 1200,
      accounts: 340,
      edges: 890,
      active_collectors: 12,
      alerts_24h: 5,
    };
    mockRepo.getOverview.mockResolvedValue(overview);

    const result = await controller.getOverview();

    expect(mockRepo.getOverview).toHaveBeenCalledOnce();
    expect(result).toEqual(overview);
  });

  it('getThroughput delegates to repo.getThroughput', async () => {
    const throughput = [
      { bucket: '2026-05-18T10:00:00Z', count: 42 },
      { bucket: '2026-05-18T09:00:00Z', count: 38 },
    ];
    mockRepo.getThroughput.mockResolvedValue(throughput);

    const result = await controller.getThroughput();

    expect(mockRepo.getThroughput).toHaveBeenCalledOnce();
    expect(result).toEqual(throughput);
  });

  it('getScoreDistribution delegates to repo.getScoreDistribution', async () => {
    const distribution = [
      { bucket: 0.0, count: 100 },
      { bucket: 0.1, count: 200 },
    ];
    mockRepo.getScoreDistribution.mockResolvedValue(distribution);

    const result = await controller.getScoreDistribution();

    expect(mockRepo.getScoreDistribution).toHaveBeenCalledOnce();
    expect(result).toEqual(distribution);
  });

  it('getCollectorHealth delegates to repo.getCollectorHealth', async () => {
    const health = [
      { trust_tier: 'verified', count: 8, avg_trust_score: 0.92 },
      { trust_tier: 'unverified', count: 3, avg_trust_score: 0.45 },
    ];
    mockRepo.getCollectorHealth.mockResolvedValue(health);

    const result = await controller.getCollectorHealth();

    expect(mockRepo.getCollectorHealth).toHaveBeenCalledOnce();
    expect(result).toEqual(health);
  });
});
