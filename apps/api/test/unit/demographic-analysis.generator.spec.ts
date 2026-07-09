import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DemographicAnalysisGenerator } from '../../src/app/modules/reports/generators/demographic-analysis.generator';
import type { ReportAggregationsRepository } from '../../src/app/modules/reports/report-aggregations.repository';

describe('DemographicAnalysisGenerator', () => {
  let agg: {
    demographicBreakdown: ReturnType<typeof vi.fn>;
    culturalIdentityBreakdown: ReturnType<typeof vi.fn>;
  };
  let generator: DemographicAnalysisGenerator;

  beforeEach(() => {
    vi.clearAllMocks();
    agg = {
      demographicBreakdown: vi.fn().mockResolvedValue([{ label: '18-24', count: 20 }]),
      culturalIdentityBreakdown: vi.fn().mockResolvedValue([{ label: 'diaspora', count: 9 }]),
    };
    generator = new DemographicAnalysisGenerator(agg as unknown as ReportAggregationsRepository);
  });

  it('has the correct report type', () => {
    expect(generator.type).toBe('demographic-analysis');
  });

  it('aggregates each allow-listed demographic column with the window', async () => {
    const content = await generator.generate({ days: 60, limit: 8 });

    expect(agg.demographicBreakdown).toHaveBeenCalledWith('author_age_range', 60, 8);
    expect(agg.demographicBreakdown).toHaveBeenCalledWith('geographic_signals', 60, 8);
    expect(agg.demographicBreakdown).toHaveBeenCalledWith('target_demographic', 60, 8);
    expect(agg.culturalIdentityBreakdown).toHaveBeenCalledWith(60, 8);

    const headings = content.sections.map((s) => s.heading);
    expect(headings).toEqual([
      'Overview',
      'Author Age Range',
      'Geographic Signals',
      'Target Demographic',
      'Cultural Identity Signals',
    ]);
    expect(content.sections[1]!.table?.rows).toEqual([['18-24', 20]]);
    expect(content.sections[4]!.table?.rows).toEqual([['diaspora', 9]]);
  });

  it('defaults the window to 30 days', async () => {
    await generator.generate({});
    expect(agg.demographicBreakdown).toHaveBeenCalledWith('author_age_range', 30, undefined);
  });

  it('produces valid empty sections when there is no demographic data', async () => {
    agg.demographicBreakdown.mockResolvedValue([]);
    agg.culturalIdentityBreakdown.mockResolvedValue([]);

    const content = await generator.generate({});

    expect(content.sections).toHaveLength(5);
    expect(content.sections[1]!.table?.rows).toEqual([]);
    expect(content.summary).toContain('0 distinct demographic signal values');
  });
});
