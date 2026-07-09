import { Injectable } from '@nestjs/common';
import { ReportAggregationsRepository } from '../report-aggregations.repository';
import {
  ReportContent,
  ReportGenerator,
  ReportParams,
  ReportSection,
  ReportType,
} from '../report-content.types';

/**
 * entity-network — the entity co-occurrence graph: top entities by mention
 * count and the strongest co-occurrence edges (entities appearing together in
 * the same observation).
 */
@Injectable()
export class EntityNetworkGenerator implements ReportGenerator {
  readonly type: ReportType = 'entity-network';

  constructor(private readonly agg: ReportAggregationsRepository) {}

  async generate(params: ReportParams): Promise<ReportContent> {
    const generatedAt = new Date();

    const [entities, coOccurrences] = await Promise.all([
      this.agg.topEntities(params.limit),
      this.agg.entityCoOccurrences(params.limit),
    ]);

    const sections: ReportSection[] = [
      {
        heading: 'Overview',
        metrics: [
          { label: 'Top entities', value: entities.length },
          { label: 'Co-occurrence edges', value: coOccurrences.length },
          {
            label: 'Strongest edge weight',
            value: coOccurrences[0]?.weight ?? 0,
          },
        ],
      },
      {
        heading: 'Top Entities',
        description: 'Entities ranked by total mention count.',
        table: {
          columns: ['Entity', 'Type', 'Mentions'],
          rows: entities.map((e) => [e.name, e.entity_type, e.mention_count]),
        },
      },
      {
        heading: 'Entity Co-occurrences',
        description: 'Entity pairs mentioned together, ranked by shared-observation weight.',
        table: {
          columns: ['Source', 'Target', 'Co-occurrences'],
          rows: coOccurrences.map((c) => [
            `${c.source_name} (${c.source_type})`,
            `${c.target_name} (${c.target_type})`,
            c.weight,
          ]),
        },
      },
    ];

    const title = `Entity Network Report — ${generatedAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    const summary = `${entities.length} top entities and ${coOccurrences.length} co-occurrence edges mapped across the entity graph.`;

    return { title, summary, sections };
  }
}
