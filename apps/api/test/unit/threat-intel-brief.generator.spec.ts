import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThreatIntelBriefGenerator } from '../../src/app/modules/reports/generators/threat-intel-brief.generator';
import type { ReportAggregationsRepository } from '../../src/app/modules/reports/report-aggregations.repository';

describe('ThreatIntelBriefGenerator', () => {
  let agg: {
    topNarrativeDomains: ReturnType<typeof vi.fn>;
    topManipulationTactics: ReturnType<typeof vi.fn>;
    countHighThreatObservations: ReturnType<typeof vi.fn>;
    topFlaggedAccounts: ReturnType<typeof vi.fn>;
    recentCampaigns: ReturnType<typeof vi.fn>;
  };
  let generator: ThreatIntelBriefGenerator;

  beforeEach(() => {
    vi.clearAllMocks();
    agg = {
      topNarrativeDomains: vi.fn().mockResolvedValue([{ label: 'health', count: 12 }]),
      topManipulationTactics: vi.fn().mockResolvedValue([{ label: 'fear_appeal', count: 8 }]),
      countHighThreatObservations: vi.fn().mockResolvedValue(42),
      topFlaggedAccounts: vi.fn().mockResolvedValue([
        {
          platform_author_id: 'acct-1',
          platform: 'x_twitter',
          coordination_score: 0.9,
          automation_score: 0.7,
          trust_score_current: 0.2,
          observation_count: 30,
        },
      ]),
      recentCampaigns: vi.fn().mockResolvedValue([
        {
          campaign_id: 'camp-1',
          name: 'Op Foo',
          status: 'confirmed',
          coordination_score: 0.85,
          account_count: 5,
          observation_count: 100,
          last_activity_at: '2026-07-01T00:00:00Z',
        },
      ]),
    };
    generator = new ThreatIntelBriefGenerator(agg as unknown as ReportAggregationsRepository);
  });

  it('has the correct report type', () => {
    expect(generator.type).toBe('threat-intel-brief');
  });

  it('runs every aggregation with the requested window and builds all sections', async () => {
    const content = await generator.generate({ days: 14, limit: 5 });

    expect(agg.topNarrativeDomains).toHaveBeenCalledWith(14, 5);
    expect(agg.topManipulationTactics).toHaveBeenCalledWith(14, 5);
    expect(agg.countHighThreatObservations).toHaveBeenCalledWith(14);
    expect(agg.recentCampaigns).toHaveBeenCalledWith(14, 5);

    const headings = content.sections.map((s) => s.heading);
    expect(headings).toEqual([
      'Overview',
      'Top Narrative Domains',
      'Top Manipulation Tactics',
      'Top Flagged Accounts',
      'Recent Campaigns',
    ]);

    const overview = content.sections[0]!;
    expect(overview.metrics).toContainEqual({ label: 'High-threat observations', value: 42 });

    const domainTable = content.sections[1]!.table;
    expect(domainTable?.rows).toEqual([['health', 12]]);

    const acctTable = content.sections[3]!.table;
    // coordination 0.9 -> 90%, automation 0.7 -> 70%
    expect(acctTable?.rows[0]).toEqual(['acct-1', 'x_twitter', '90%', '70%', 30]);

    expect(content.summary).toContain('42 high-threat observations');
  });

  it('defaults the window to 7 days when not provided', async () => {
    await generator.generate({});
    expect(agg.countHighThreatObservations).toHaveBeenCalledWith(7);
  });

  it('produces valid empty sections when aggregations return nothing', async () => {
    agg.topNarrativeDomains.mockResolvedValue([]);
    agg.topManipulationTactics.mockResolvedValue([]);
    agg.countHighThreatObservations.mockResolvedValue(0);
    agg.topFlaggedAccounts.mockResolvedValue([]);
    agg.recentCampaigns.mockResolvedValue([]);

    const content = await generator.generate({});

    expect(content.sections).toHaveLength(5);
    expect(content.sections[1]!.table?.rows).toEqual([]);
    expect(content.summary).toContain('0 high-threat observations');
  });
});
