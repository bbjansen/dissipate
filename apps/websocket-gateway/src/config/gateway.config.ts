import { z } from 'zod';

export const GatewayConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']),
  PORT: z.coerce.number().default(3001),
  RABBITMQ_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  DATABASE_URL: z.string().url(),
  CORS_ORIGINS: z.string(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  API_KEY_CACHE_TTL_MS: z.coerce.number().default(60_000),
  API_KEY_CACHE_MAX_SIZE: z.coerce.number().default(10_000),
  SOCKET_PING_TIMEOUT_MS: z.coerce.number().default(20_000),
  SOCKET_PING_INTERVAL_MS: z.coerce.number().default(25_000),
});

export type GatewayConfig = z.infer<typeof GatewayConfigSchema>;

export function loadAndValidateConfig(): GatewayConfig {
  const result = GatewayConfigSchema.safeParse(process.env);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Gateway config validation failed:\n${formatted}`);
  }
  return result.data;
}
