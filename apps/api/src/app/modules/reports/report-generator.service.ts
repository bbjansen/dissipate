import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ReportsRepository } from './reports.repository';
import { buildReportHtml } from './report-html.builder';
import {
  REPORT_GENERATORS,
  REPORT_TYPES,
  ReportGenerator,
  ReportParams,
  ReportType,
} from './report-content.types';

/** Result returned to the trigger endpoint after a report is generated. */
export interface GeneratedReportSummary {
  id: string;
  type: ReportType;
  title: string;
  summary: string;
  created_at: Date;
}

/**
 * Registry + orchestrator for the server-side report generators.
 *
 * Given a report type + params it: (1) resolves the matching generator, (2)
 * runs its real SQL aggregations to build structured `sections`, (3) renders
 * the printable HTML (injecting the requesting user), and (4) persists a row
 * in `generated_reports` via ReportsRepository so it surfaces through the
 * existing `GET /reports/generated` + `/:id` retrieval endpoints.
 */
@Injectable()
export class ReportGeneratorService {
  private readonly registry: Map<ReportType, ReportGenerator>;

  constructor(
    private readonly reports: ReportsRepository,
    @Inject(REPORT_GENERATORS) generators: ReportGenerator[]
  ) {
    this.registry = new Map<ReportType, ReportGenerator>(generators.map((g) => [g.type, g]));
  }

  /** True when `type` maps to a known generator. */
  isSupported(type: string): type is ReportType {
    return this.registry.has(type as ReportType);
  }

  /**
   * Run the generator for `type`, persist the result, and return its summary.
   * `generatedBy` is the requesting user id, recorded on the row and rendered
   * into the report footer.
   */
  async generate(
    type: string,
    params: ReportParams,
    generatedBy: string
  ): Promise<GeneratedReportSummary> {
    const generator = this.registry.get(type as ReportType);
    if (!generator) {
      throw new BadRequestException(
        `Unknown report type "${type}". Supported: ${REPORT_TYPES.join(', ')}.`
      );
    }

    const generatedAt = new Date();
    const content = await generator.generate(params);

    const html = buildReportHtml({
      title: content.title,
      summary: content.summary,
      sections: content.sections,
      generatedAt,
      generatedBy,
    });

    const saved = await this.reports.saveGeneratedReport({
      template: type,
      title: content.title,
      html_content: html,
      generated_by: generatedBy,
      metadata: {
        summary: content.summary,
        params: { days: params.days ?? null, limit: params.limit ?? null },
        content: content.sections,
      },
    });

    return {
      id: saved.id,
      type: generator.type,
      title: saved.title,
      summary: content.summary,
      created_at: saved.created_at,
    };
  }
}
