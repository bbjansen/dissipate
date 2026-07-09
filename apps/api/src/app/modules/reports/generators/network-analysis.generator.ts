import { Injectable } from '@nestjs/common';
import { ReportAggregationsRepository } from '../report-aggregations.repository';
import {
  ReportContent,
  ReportGenerator,
  ReportParams,
  ReportSection,
  ReportType,
} from '../report-content.types';

const DEFAULT_DAYS = 7;

function pct(value: number | null): string {
  return value === null ? '--' : `${Math.round(value * 100)}%`;
}

/**
 * network-analysis — the account coordination network: graph statistics,
 * high-coordination accounts, and the strongest coordination edges (with
 * campaign membership) over the window.
 */
@Injectable()
export class NetworkAnalysisGenerator implements ReportGenerator {
  readonly type: ReportType = 'network-analysis';

  constructor(private readonly agg: ReportAggregationsRepository) {}

  async generate(params: ReportParams): Promise<ReportContent> {
    const days = params.days ?? DEFAULT_DAYS;
    const generatedAt = new Date();

    const [stats, accounts, edges] = await Promise.all([
      this.agg.networkStats(days),
      this.agg.highCoordinationAccounts(days, params.limit),
      this.agg.topNetworkEdges(days, params.limit),
    ]);

    const sections: ReportSection[] = [
      {
        heading: 'Graph Statistics',
        description: 'Account coordination network structure over the window.',
        metrics: [
          { label: 'Window (days)', value: days },
          { label: 'Edges', value: stats.edge_count },
          { label: 'Nodes', value: stats.node_count },
          { label: 'Avg edge weight', value: stats.avg_weight },
          { label: 'Clustered accounts', value: stats.clustered_accounts },
        ],
      },
      {
        heading: 'High-Coordination Accounts',
        description: 'Accounts ranked by coordination score.',
        table: {
          columns: ['Author', 'Platform', 'Coordination', 'Automation', 'Observations'],
          rows: accounts.map((a) => [
            a.platform_author_id,
            a.platform,
            pct(a.coordination_score),
            pct(a.automation_score),
            a.observation_count,
          ]),
        },
      },
      {
        heading: 'Top Coordination Edges',
        description: 'Strongest coordination edges by weight, with campaign membership.',
        table: {
          columns: ['Source', 'Target', 'Type', 'Weight', 'Campaign'],
          rows: edges.map((e) => [
            e.source_platform_author_id,
            e.target_platform_author_id,
            e.edge_type,
            e.weight.toFixed(4),
            e.campaign_id ?? '--',
          ]),
        },
      },
    ];

    const title = `Network Analysis — ${generatedAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    const summary = `${stats.node_count} accounts and ${stats.edge_count} coordination edges analysed (last ${days} days).`;

    return { title, summary, sections };
  }
}
