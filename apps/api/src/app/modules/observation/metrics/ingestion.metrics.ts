// apps/api/src/app/modules/observation/metrics/ingestion.metrics.ts
//
// In-process metrics for observation ingestion.
//
// The codebase does not depend on `prom-client` (or any specific metrics
// library) yet — adding such a dependency is the responsibility of the
// observability work-stream. This module provides a tiny, dependency-free,
// thread-safe counter registry that:
//
//   - lets the budget enforcement code emit `dp_observations_rejected_total{reason=...}`
//     today (used by tests and exposed via the health module),
//   - is shaped like Prometheus labelled counters so a future swap to
//     `prom-client` is a drop-in (`inc()` -> `counter.inc({reason}, 1)`).
//
// The counters are exposed via `getSnapshot()` for tests and an optional
// scrape endpoint. They are NEVER reset by application code; restarts wipe
// them, which is the same semantics as Prometheus default counters.
import { Injectable } from '@nestjs/common';

export type RejectionReason =
  | 'budget_exhausted'
  | 'validation_failed'
  | 'duplicate'
  | 'broker_unavailable';

@Injectable()
export class IngestionMetrics {
  private readonly observationsRejected = new Map<RejectionReason, number>();

  incObservationsRejected(reason: RejectionReason, by = 1): void {
    const prev = this.observationsRejected.get(reason) ?? 0;
    this.observationsRejected.set(reason, prev + by);
  }

  getObservationsRejected(reason: RejectionReason): number {
    return this.observationsRejected.get(reason) ?? 0;
  }

  /**
   * Snapshot used by the health controller (text/plain Prometheus exposition
   * format) and by tests. Keys are stable counter names; values are
   * { labels, value } tuples.
   */
  getSnapshot(): Array<{ name: string; labels: Record<string, string>; value: number }> {
    const out: Array<{ name: string; labels: Record<string, string>; value: number }> = [];
    for (const [reason, value] of this.observationsRejected) {
      out.push({ name: 'dp_observations_rejected_total', labels: { reason }, value });
    }
    return out;
  }
}
