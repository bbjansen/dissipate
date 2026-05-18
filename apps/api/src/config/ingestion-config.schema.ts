import { z } from 'zod';

export const ingestionConfigSchema = z.object({
  DATABASE_URL:               z.string().url().startsWith('postgresql://'),
  RABBITMQ_URL:               z.string().url().startsWith('amqp://'),
  REDIS_URL:                  z.string().url(),
  REDIS_AUTH_URL:             z.string().url().optional(),
  JWT_PRIVATE_KEY:            z.string().optional(),
  JWT_PUBLIC_KEY:             z.string().optional(),
  MAX_BATCH_SIZE:             z.coerce.number().int().min(1).max(500).default(100),
  MAX_BODY_SIZE_BYTES:        z.coerce.number().int().default(1048576),
  MAX_OBSERVED_AT_AGE_DAYS:   z.coerce.number().int().default(30),
  MAX_OBSERVED_AT_FUTURE_MINUTES: z.coerce.number().int().default(5),
  DP_EPSILON_MIN:             z.coerce.number().default(0.1),
  DP_EPSILON_MAX:             z.coerce.number().default(10.0),
  TIER3_MIN_POST_COUNT:       z.coerce.number().int().default(50),
  TIER3_MIN_AUTHOR_COUNT:     z.coerce.number().int().default(10),
  OUTBOX_POLL_INTERVAL_MS:    z.coerce.number().int().default(5000),
  OUTBOX_MAX_ATTEMPTS:        z.coerce.number().int().default(5),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.coerce.number().int().default(5),
  CIRCUIT_BREAKER_WINDOW_MS:  z.coerce.number().int().default(30000),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: z.coerce.number().int().default(30000),
  NODE_ENV:                   z.enum(['production', 'development', 'test']).default('development'),
  LOG_LEVEL:                  z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type IngestionConfig = z.infer<typeof ingestionConfigSchema>;
