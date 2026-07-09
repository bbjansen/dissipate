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
 * threat-intel-brief — current threat-landscape summary: top narrative
 * domains, top manipulation tactics, high-threat observation count, top
 * flagged accounts, and recent campaigns over the look-back window.
 */
@Injectable()
export class ThreatIntelBriefGenerator implements ReportGenerator {
  readonly type: ReportType = 'threat-intel-brief';

  constructor(private readonly agg: ReportAggregationsRepository) {}

  async generate(params: ReportParams): Promise<ReportContent> {
    const days = params.days ?? DEFAULT_DAYS;
    const generatedAt = new Date();

    const [domains, tactics, highThreat, accounts, campaigns] = await Promise.all([
      this.agg.topNarrativeDomains(days, params.limit),
      this.agg.topManipulationTactics(days, params.limit),
      this.agg.countHighThreatObservations(days),
      this.agg.topFlaggedAccounts(params.limit),
      this.agg.recentCampaigns(days, params.limit),
    ]);

    const sections: ReportSection[] = [
      {
        heading: 'Overview',
        metrics: [
          { label: 'Window (days)', value: days },
          { label: 'High-threat observations', value: highThreat },
          { label: 'Top narrative domains', value: domains.length },
          { label: 'Recent campaigns', value: campaigns.length },
        ],
      },
      {
        heading: 'Top Narrative Domains',
        description: 'Most prevalent enriched narrative domains in the window.',
        table: {
          columns: ['Narrative Domain', 'Observations'],
          rows: domains.map((d) => [d.label, d.count]),
        },
      },
      {
        heading: 'Top Manipulation Tactics',
        description: 'Manipulation tactics detected across observations.',
        table: {
          columns: ['Tactic', 'Occurrences'],
          rows: tactics.map((t) => [t.label, t.count]),
        },
      },
      {
        heading: 'Top Flagged Accounts',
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
        heading: 'Recent Campaigns',
        description: 'Active campaigns with activity in the window.',
        table: {
          columns: ['Campaign', 'Status', 'Coordination', 'Accounts', 'Observations'],
          rows: campaigns.map((c) => [
            c.name ?? c.campaign_id,
            c.status,
            pct(c.coordination_score),
            c.account_count,
            c.observation_count,
          ]),
        },
      },
    ];

    const title = `Threat Intelligence Brief — ${generatedAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    const summary = `${highThreat} high-threat observations across ${domains.length} narrative domains and ${campaigns.length} active campaigns (last ${days} days).`;

    return { title, summary, sections };
  }
}
