import { Injectable } from '@nestjs/common';
import { ReportAggregationsRepository, AuditGroup } from '../report-aggregations.repository';
import {
  ReportContent,
  ReportGenerator,
  ReportParams,
  ReportSection,
  ReportType,
} from '../report-content.types';

const DEFAULT_DAYS = 30;

/**
 * compliance-audit — audit-log summary for regulatory review: total actions
 * and action counts grouped by actor, role, action type, and resource type
 * over the window.
 *
 * Group-by columns are allow-listed here (never user input) so the aggregation
 * repository can safely interpolate the identifier.
 */
@Injectable()
export class ComplianceAuditGenerator implements ReportGenerator {
  readonly type: ReportType = 'compliance-audit';

  constructor(private readonly agg: ReportAggregationsRepository) {}

  private groupSection(heading: string, description: string, groups: AuditGroup[]): ReportSection {
    return {
      heading,
      description,
      table: {
        columns: [heading, 'Actions'],
        rows: groups.map((g) => [g.label, g.count]),
      },
    };
  }

  async generate(params: ReportParams): Promise<ReportContent> {
    const days = params.days ?? DEFAULT_DAYS;
    const generatedAt = new Date();

    const [total, byActor, byRole, byAction, byResource] = await Promise.all([
      this.agg.auditTotal(days),
      this.agg.auditGroupBy('actor_id', days, params.limit),
      this.agg.auditGroupBy('actor_role', days, params.limit),
      this.agg.auditGroupBy('action', days, params.limit),
      this.agg.auditGroupBy('resource_type', days, params.limit),
    ]);

    const sections: ReportSection[] = [
      {
        heading: 'Overview',
        metrics: [
          { label: 'Window (days)', value: days },
          { label: 'Total actions', value: total },
          { label: 'Distinct actors', value: byActor.length },
          { label: 'Distinct actions', value: byAction.length },
        ],
      },
      this.groupSection('Actor', 'Actions grouped by actor.', byActor),
      this.groupSection('Role', 'Actions grouped by actor role.', byRole),
      this.groupSection('Action', 'Actions grouped by action type.', byAction),
      this.groupSection('Resource Type', 'Actions grouped by resource type.', byResource),
    ];

    const title = `Compliance Audit — ${generatedAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    const summary = `${total} audit actions from ${byActor.length} actors across ${byAction.length} action types (last ${days} days).`;

    return { title, summary, sections };
  }
}
