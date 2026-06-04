// Shared infrastructure-layer DI tokens and constants.
//
// Symbols are intentionally constructed once at module load and re-exported
// from `@dissipate/infrastructure` (or via deep-path `@dissipate/infrastructure/database/tokens`)
// so every workspace references the same identity at runtime.
//
// Historical note: `DRIZZLE_CONNECTION` is retained for now because some apps
// still register a Postgres connection under that symbol. Renaming it is
// tracked separately from the Drizzle removal sub-project to keep the diff
// surface bounded.
export const DRIZZLE_CONNECTION = Symbol('DRIZZLE_CONNECTION');
export const RABBITMQ_CONNECTION = Symbol('RABBITMQ_CONNECTION');
export const REDIS_AUTH_CONNECTION = Symbol('REDIS_AUTH_CONNECTION');
export const REDIS_RATELIMIT_CONNECTION = Symbol('REDIS_RATELIMIT_CONNECTION');

// Re-export canonical exchange names for modules that import from
// `@dissipate/infrastructure/database/tokens`.
// Canonical source: libs/queues/src/exchanges.ts.
export const EXCHANGE = {
  INGEST_RAW:        'ingest.raw',
  INGEST_VALID:      'ingest.valid',
  ANALYSIS_FANOUT:   'analysis.fanout',
  ANALYSIS_READY:    'analysis.ready',
  ANALYSIS_COMPLETE: 'analysis.complete',
  ALERTS_TRIGGER:    'alerts.trigger',
  QUARANTINE:        'quarantine',
  DLQ_QUARANTINE:    'dlq.quarantine',
  MODEL_EVENTS:      'model.events',
  DELETION:          'dissipate.deletion',
} as const;
