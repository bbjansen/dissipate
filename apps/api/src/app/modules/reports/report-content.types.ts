/**
 * Structured report content produced by the generators.
 *
 * Each generator returns a `ReportContent`: a machine-readable `sections`
 * payload (stored on `generated_reports.metadata.content`) plus the derived
 * title/summary and the rendered `html_content` the dashboard downloads.
 */

/** A single table inside a report section: header labels + row cells. */
export interface ReportTable {
  columns: string[];
  /** Each row is an array of cell values, positionally aligned to `columns`. */
  rows: Array<Array<string | number>>;
}

/** A named block of the report. Either narrative text, a metric grid, or a table. */
export interface ReportSection {
  heading: string;
  /** Optional lead paragraph. */
  description?: string;
  /** Optional key/value metric grid (e.g. "High-threat observations: 42"). */
  metrics?: Array<{ label: string; value: string | number }>;
  /** Optional tabular breakdown. */
  table?: ReportTable;
}

/**
 * The structured output every generator produces. `sections` is persisted
 * verbatim (on metadata.content) so the report can be re-rendered or consumed
 * programmatically. The registry renders these into the printable HTML the
 * dashboard views/downloads, injecting the requesting user into the footer.
 */
export interface ReportContent {
  /** Report title, e.g. "Threat Intelligence Brief — Jul 9, 2026". */
  title: string;
  /** One-line human summary shown in the library / metadata. */
  summary: string;
  /** Ordered, machine-readable sections. */
  sections: ReportSection[];
}

/** Time-window params common to every generator. Defaults applied per-type. */
export interface ReportParams {
  /** Look-back window in days. Defaults per generator (7 or 30). */
  days?: number;
  /** Max rows per ranked table. Clamped by each aggregation query. */
  limit?: number;
}

/** The five server-generated report types. */
export const REPORT_TYPES = [
  'threat-intel-brief',
  'entity-network',
  'demographic-analysis',
  'network-analysis',
  'compliance-audit',
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

/** Contract implemented by every per-type generator. */
export interface ReportGenerator {
  readonly type: ReportType;
  generate(params: ReportParams): Promise<ReportContent>;
}

/**
 * DI token for the array of registered generators. The module binds this to
 * a factory that collects every per-type generator, so ReportGeneratorService
 * depends on a single injected collection rather than each generator class.
 */
export const REPORT_GENERATORS = Symbol('REPORT_GENERATORS');
