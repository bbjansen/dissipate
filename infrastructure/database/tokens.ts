export const DRIZZLE_CONNECTION = Symbol('DRIZZLE_CONNECTION');
export const RABBITMQ_CONNECTION = Symbol('RABBITMQ_CONNECTION');
export const REDIS_CONNECTION = Symbol('REDIS_CONNECTION');

export const EXCHANGE = {
  INGEST_RAW:   'ingest.raw',
  INGEST_VALID: 'ingest.valid',
  DELETION:     'dissipate.deletion',
} as const;
