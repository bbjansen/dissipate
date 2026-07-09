import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ComplianceAuditGenerator } from '../../src/app/modules/reports/generators/compliance-audit.generator';
import type { ReportAggregationsRepository } from '../../src/app/modules/reports/report-aggregations.repository';

describe('ComplianceAuditGenerator', () => {
  let agg: {
    auditTotal: ReturnType<typeof vi.fn>;
    auditGroupBy: ReturnType<typeof vi.fn>;
  };
  let generator: ComplianceAuditGenerator;

  beforeEach(() => {
    vi.clearAllMocks();
    agg = {
      auditTotal: vi.fn().mockResolvedValue(200),
      auditGroupBy: vi
        .fn()
        .mockImplementation((column: string) =>
          Promise.resolve([{ label: `${column}-val`, count: 5 }])
        ),
    };
    generator = new ComplianceAuditGenerator(agg as unknown as ReportAggregationsRepository);
  });

  it('has the correct report type', () => {
    expect(generator.type).toBe('compliance-audit');
  });

  it('groups by actor, role, action, and resource over the window', async () => {
    const content = await generator.generate({ days: 90, limit: 20 });

    expect(agg.auditTotal).toHaveBeenCalledWith(90);
    expect(agg.auditGroupBy).toHaveBeenCalledWith('actor_id', 90, 20);
    expect(agg.auditGroupBy).toHaveBeenCalledWith('actor_role', 90, 20);
    expect(agg.auditGroupBy).toHaveBeenCalledWith('action', 90, 20);
    expect(agg.auditGroupBy).toHaveBeenCalledWith('resource_type', 90, 20);

    const headings = content.sections.map((s) => s.heading);
    expect(headings).toEqual(['Overview', 'Actor', 'Role', 'Action', 'Resource Type']);

    expect(content.sections[0]!.metrics).toContainEqual({ label: 'Total actions', value: 200 });
    expect(content.sections[1]!.table?.rows).toEqual([['actor_id-val', 5]]);
    expect(content.summary).toContain('200 audit actions');
  });

  it('defaults the window to 30 days', async () => {
    await generator.generate({});
    expect(agg.auditTotal).toHaveBeenCalledWith(30);
  });

  it('produces valid empty sections with no audit activity', async () => {
    agg.auditTotal.mockResolvedValue(0);
    agg.auditGroupBy.mockResolvedValue([]);

    const content = await generator.generate({});

    expect(content.sections).toHaveLength(5);
    expect(content.sections[1]!.table?.rows).toEqual([]);
    expect(content.summary).toContain('0 audit actions');
  });
});
