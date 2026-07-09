import { Injectable } from '@nestjs/common';
import { ReportAggregationsRepository, LabelCount } from '../report-aggregations.repository';
import {
  ReportContent,
  ReportGenerator,
  ReportParams,
  ReportSection,
  ReportType,
} from '../report-content.types';

const DEFAULT_DAYS = 30;

/**
 * demographic-analysis — aggregates the demographic / cultural enrichment
 * signals: author age range, geographic signals, cultural identity signals,
 * and target demographic distributions over the window.
 *
 * Scalar columns are allow-listed here (never derived from user input) so the
 * aggregation repository can safely interpolate the identifier.
 */
@Injectable()
export class DemographicAnalysisGenerator implements ReportGenerator {
  readonly type: ReportType = 'demographic-analysis';

  constructor(private readonly agg: ReportAggregationsRepository) {}

  private breakdownSection(
    heading: string,
    description: string,
    rows: LabelCount[]
  ): ReportSection {
    return {
      heading,
      description,
      table: {
        columns: ['Signal', 'Observations'],
        rows: rows.map((r) => [r.label, r.count]),
      },
    };
  }

  async generate(params: ReportParams): Promise<ReportContent> {
    const days = params.days ?? DEFAULT_DAYS;
    const generatedAt = new Date();

    const [ageRange, geographic, targetDemo, cultural] = await Promise.all([
      this.agg.demographicBreakdown('author_age_range', days, params.limit),
      this.agg.demographicBreakdown('geographic_signals', days, params.limit),
      this.agg.demographicBreakdown('target_demographic', days, params.limit),
      this.agg.culturalIdentityBreakdown(days, params.limit),
    ]);

    const totalSignals = ageRange.length + geographic.length + targetDemo.length + cultural.length;

    const sections: ReportSection[] = [
      {
        heading: 'Overview',
        metrics: [
          { label: 'Window (days)', value: days },
          { label: 'Age-range buckets', value: ageRange.length },
          { label: 'Geographic signals', value: geographic.length },
          { label: 'Target demographics', value: targetDemo.length },
          { label: 'Cultural signals', value: cultural.length },
        ],
      },
      this.breakdownSection(
        'Author Age Range',
        'Distribution of inferred author age ranges.',
        ageRange
      ),
      this.breakdownSection(
        'Geographic Signals',
        'Distribution of inferred geographic signals.',
        geographic
      ),
      this.breakdownSection(
        'Target Demographic',
        'Demographics the content appears to target.',
        targetDemo
      ),
      this.breakdownSection(
        'Cultural Identity Signals',
        'Cultural identity signals detected across observations.',
        cultural
      ),
    ];

    const title = `Demographic Analysis — ${generatedAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    const summary = `${totalSignals} distinct demographic signal values aggregated across age, geography, targeting, and cultural identity (last ${days} days).`;

    return { title, summary, sections };
  }
}
