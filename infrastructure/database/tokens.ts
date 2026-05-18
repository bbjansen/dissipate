export const DRIZZLE_CONNECTION = Symbol('DRIZZLE_CONNECTION');
export const RABBITMQ_CONNECTION = Symbol('RABBITMQ_CONNECTION');
export const REDIS_CONNECTION = Symbol('REDIS_CONNECTION');
export const REDIS_AUTH_CONNECTION = Symbol('REDIS_AUTH_CONNECTION');
export const REDIS_RATELIMIT_CONNECTION = Symbol('REDIS_RATELIMIT_CONNECTION');

// Re-export canonical exchange names for modules that import from infrastructure/
// Canonical source: libs/queues/src/exchanges.ts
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
