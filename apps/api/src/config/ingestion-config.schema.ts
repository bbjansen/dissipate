import { z } from 'zod';

/**
 * Security-critical secret validators.
 *
 * JWT keys are RS256 PEM-encoded. They MUST be present in production —
 * silent fallbacks turn the entire auth subsystem into a forgery oracle.
 */
const PEM_PRIVATE = /-----BEGIN (?:RSA )?PRIVATE KEY-----/;
const PEM_PUBLIC = /-----BEGIN PUBLIC KEY-----/;

const jwtPrivateKeySchema = z
  .string()
  .min(1, 'JWT_PRIVATE_KEY is required')
  .refine((v) => PEM_PRIVATE.test(v), 'JWT_PRIVATE_KEY must be a PEM-encoded RSA private key');

const jwtPublicKeySchema = z
  .string()
  .min(1, 'JWT_PUBLIC_KEY is required')
  .refine((v) => PEM_PUBLIC.test(v), 'JWT_PUBLIC_KEY must be a PEM-encoded RSA public key');

const cookieSecretSchema = z
  .string()
  .min(32, 'COOKIE_SECRET must be at least 32 characters');

const corsOriginsSchema = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
  );

export const ingestionConfigSchema = z
  .object({
    DATABASE_URL:               z.string().url().startsWith('postgresql://'),
    RABBITMQ_URL:               z.string().url().startsWith('amqp://'),
    REDIS_URL:                  z.string().url(),
    REDIS_AUTH_URL:             z.string().url().optional(),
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

    // Auth / crypto secrets — fail loudly if missing rather than booting an
    // unsigned-token API.
    JWT_PRIVATE_KEY: jwtPrivateKeySchema,
    JWT_PUBLIC_KEY:  jwtPublicKeySchema,
    COOKIE_SECRET:   cookieSecretSchema,

    // Comma-separated allowlist. Empty string -> empty array.
    // In production, empty means "no cross-origin requests allowed" (fail closed).
    // In dev/test, http://localhost:* is implicitly permitted by main.ts.
    CORS_ALLOWED_ORIGINS: corsOriginsSchema,
  })
  .superRefine((cfg, ctx) => {
    if (cfg.NODE_ENV === 'production' && cfg.CORS_ALLOWED_ORIGINS.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ALLOWED_ORIGINS'],
        message:
          'CORS_ALLOWED_ORIGINS must contain at least one origin in production. ' +
          'Set CORS_ALLOWED_ORIGINS=https://dashboard.example.com (comma-separated for multiple).',
      });
    }
  });

export type IngestionConfig = z.infer<typeof ingestionConfigSchema>;
