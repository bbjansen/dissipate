/**
 * Audit log — diagnostics module stub.
 *
 * Decision: The append-only filter-audit log (inserting, querying, pruning
 * shield-filter events) belongs in the shield domain because:
 *
 *   1. The schema, write path, and pruning logic are tightly coupled to the
 *      shield content-filtering pipeline in background/shield-audit.ts.
 *   2. The audit events are produced exclusively by shield filter rules; the
 *      diagnostics module only *reads* aggregate statistics from the log.
 *
 * In Phase 6 this stub will be replaced by a thin re-export from
 * modules/shield/audit.ts once that module is scaffolded.  For now, the
 * AuditEvent type is exported from modules/diagnostics/types.ts and the
 * background/shield-audit.ts implementation remains the authoritative source.
 *
 * If you need the AuditEvent type, import it from './types'.
 * If you need to query audit statistics, use the StatsDeps interface in
 * './stats-collector.ts' and inject a real implementation at the composition
 * root.
 */

export type { AuditEvent } from './types';
