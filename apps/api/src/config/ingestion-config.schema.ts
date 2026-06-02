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
    // Global per-collector, per-UTC-day differential privacy epsilon budget cap.
    // Per ADR-006 and NIST SP 800-226 recommendation eps in [1, 5]: 5.0 is the
    // upper bound of the recommended range and is applied as a daily ceiling.
    // A per-collector override may be stored on `collectors.dp_epsilon_daily_cap`.
    DP_EPSILON_DAILY_CAP:       z.coerce.number().positive().default(5.0),
    // Pepper for HMAC-SHA256 lookup hashing of collector API keys (Finding #12).
    // 64 hex chars (32 bytes). Treat as a secret of the same sensitivity as
    // HMAC_SERVER_KEY: leak permits offline brute-force of API keys.
    API_KEY_LOOKUP_PEPPER:      z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
    // Active and previous HMAC signing keys (Finding #10). Active is used for
    // signing; verification accepts active OR any previous key. Each is 64 hex
    // chars (32 bytes). Previous keys are comma-separated, ordered newest-first.
    HMAC_KEY_ACTIVE:            z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
    HMAC_KEY_PREVIOUS:          z.string().optional(),
    // Inter-service RabbitMQ message signing. Used by libs/common/rabbitmq to
    // HMAC-sign every published message. MUST be set in production; consumers
    // reject unsigned messages when MQ_SIGNING_REQUIRED=true (the default).
    MQ_SIGNING_KEY:             z.string().min(32).optional(),
    MQ_SIGNING_REQUIRED:        z.enum(['true', 'false']).default('true'),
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
    // unsigned-token API. JWT_PRIVATE_KEY / JWT_PUBLIC_KEY are required at
    // module construction (AuthModule's `requireKey` helper); schema validation
    // gives us the early structural check (PEM format), the runtime helper
    // gives us defense-in-depth.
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
    // In production, MQ_SIGNING_KEY must be set when MQ_SIGNING_REQUIRED=true
    // (the default). Booting without a signing key would silently reject all
    // outbound publishes.
    if (
      cfg.NODE_ENV === 'production' &&
      cfg.MQ_SIGNING_REQUIRED === 'true' &&
      !cfg.MQ_SIGNING_KEY
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MQ_SIGNING_KEY'],
        message:
          'MQ_SIGNING_KEY must be set in production when MQ_SIGNING_REQUIRED=true. ' +
          'Set MQ_SIGNING_KEY to a high-entropy secret shared across services, or set ' +
          'MQ_SIGNING_REQUIRED=false to disable (NOT recommended).',
      });
    }
  });

export type IngestionConfig = z.infer<typeof ingestionConfigSchema>;
