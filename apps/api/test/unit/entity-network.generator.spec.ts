import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EntityNetworkGenerator } from '../../src/app/modules/reports/generators/entity-network.generator';
import type { ReportAggregationsRepository } from '../../src/app/modules/reports/report-aggregations.repository';

describe('EntityNetworkGenerator', () => {
  let agg: {
    topEntities: ReturnType<typeof vi.fn>;
    entityCoOccurrences: ReturnType<typeof vi.fn>;
  };
  let generator: EntityNetworkGenerator;

  beforeEach(() => {
    vi.clearAllMocks();
    agg = {
      topEntities: vi.fn().mockResolvedValue([
        { entity_id: 'e1', entity_type: 'person', name: 'Alice', mention_count: 50 },
        { entity_id: 'e2', entity_type: 'org', name: 'Acme', mention_count: 30 },
      ]),
      entityCoOccurrences: vi.fn().mockResolvedValue([
        {
          source_name: 'Alice',
          source_type: 'person',
          target_name: 'Acme',
          target_type: 'org',
          weight: 17,
        },
      ]),
    };
    generator = new EntityNetworkGenerator(agg as unknown as ReportAggregationsRepository);
  });

  it('has the correct report type', () => {
    expect(generator.type).toBe('entity-network');
  });

  it('maps entities and co-occurrence edges into tables', async () => {
    const content = await generator.generate({ limit: 15 });

    expect(agg.topEntities).toHaveBeenCalledWith(15);
    expect(agg.entityCoOccurrences).toHaveBeenCalledWith(15);

    const headings = content.sections.map((s) => s.heading);
    expect(headings).toEqual(['Overview', 'Top Entities', 'Entity Co-occurrences']);

    expect(content.sections[1]!.table?.rows).toEqual([
      ['Alice', 'person', 50],
      ['Acme', 'org', 30],
    ]);
    expect(content.sections[2]!.table?.rows).toEqual([['Alice (person)', 'Acme (org)', 17]]);
    expect(content.sections[0]!.metrics).toContainEqual({
      label: 'Strongest edge weight',
      value: 17,
    });
  });

  it('handles no data with valid empty sections', async () => {
    agg.topEntities.mockResolvedValue([]);
    agg.entityCoOccurrences.mockResolvedValue([]);

    const content = await generator.generate({});

    expect(content.sections).toHaveLength(3);
    expect(content.sections[0]!.metrics).toContainEqual({
      label: 'Strongest edge weight',
      value: 0,
    });
    expect(content.sections[2]!.table?.rows).toEqual([]);
  });
});
