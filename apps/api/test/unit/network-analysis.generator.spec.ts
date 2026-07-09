import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NetworkAnalysisGenerator } from '../../src/app/modules/reports/generators/network-analysis.generator';
import type { ReportAggregationsRepository } from '../../src/app/modules/reports/report-aggregations.repository';

describe('NetworkAnalysisGenerator', () => {
  let agg: {
    networkStats: ReturnType<typeof vi.fn>;
    highCoordinationAccounts: ReturnType<typeof vi.fn>;
    topNetworkEdges: ReturnType<typeof vi.fn>;
  };
  let generator: NetworkAnalysisGenerator;

  beforeEach(() => {
    vi.clearAllMocks();
    agg = {
      networkStats: vi.fn().mockResolvedValue({
        edge_count: 120,
        node_count: 45,
        avg_weight: 0.6231,
        clustered_accounts: 7,
      }),
      highCoordinationAccounts: vi.fn().mockResolvedValue([
        {
          platform_author_id: 'acct-9',
          platform: 'reddit',
          coordination_score: 0.95,
          automation_score: null,
          trust_score_current: 0.1,
          observation_count: 12,
        },
      ]),
      topNetworkEdges: vi.fn().mockResolvedValue([
        {
          source_platform_author_id: 'a',
          target_platform_author_id: 'b',
          edge_type: 'co_timing',
          weight: 0.912345,
          campaign_id: 'camp-2',
        },
      ]),
    };
    generator = new NetworkAnalysisGenerator(agg as unknown as ReportAggregationsRepository);
  });

  it('has the correct report type', () => {
    expect(generator.type).toBe('network-analysis');
  });

  it('renders graph stats, accounts, and edges with the window', async () => {
    const content = await generator.generate({ days: 3, limit: 10 });

    expect(agg.networkStats).toHaveBeenCalledWith(3);
    expect(agg.highCoordinationAccounts).toHaveBeenCalledWith(3, 10);
    expect(agg.topNetworkEdges).toHaveBeenCalledWith(3, 10);

    const stats = content.sections[0]!;
    expect(stats.metrics).toContainEqual({ label: 'Edges', value: 120 });
    expect(stats.metrics).toContainEqual({ label: 'Nodes', value: 45 });

    // null automation renders as '--'
    expect(content.sections[1]!.table?.rows[0]).toEqual(['acct-9', 'reddit', '95%', '--', 12]);
    // weight formatted to 4 decimals, campaign preserved
    expect(content.sections[2]!.table?.rows[0]).toEqual([
      'a',
      'b',
      'co_timing',
      '0.9123',
      'camp-2',
    ]);
    expect(content.summary).toContain('45 accounts and 120 coordination edges');
  });

  it('produces a valid report when the network is empty', async () => {
    agg.networkStats.mockResolvedValue({
      edge_count: 0,
      node_count: 0,
      avg_weight: 0,
      clustered_accounts: 0,
    });
    agg.highCoordinationAccounts.mockResolvedValue([]);
    agg.topNetworkEdges.mockResolvedValue([]);

    const content = await generator.generate({});

    expect(content.sections).toHaveLength(3);
    expect(content.sections[1]!.table?.rows).toEqual([]);
    expect(content.summary).toContain('0 accounts and 0 coordination edges');
  });
});
