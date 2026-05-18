import { describe, it, expect } from 'vitest';
import { GatewayConfigSchema } from '../../src/config/gateway.config';

describe('GatewayConfigSchema', () => {
  const base = {
    NODE_ENV: 'development',
    RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
    REDIS_URL: 'redis://localhost:6379',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/dissipate',
    CORS_ORIGINS: 'https://ws.dissipate.io',
    LOG_LEVEL: 'info',
  };

  it('parses a valid config', () => {
    const result = GatewayConfigSchema.safeParse(base);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(3001); // default
      expect(result.data.API_KEY_CACHE_TTL_MS).toBe(60_000);
      expect(result.data.API_KEY_CACHE_MAX_SIZE).toBe(10_000);
    }
  });

  it('fails when RABBITMQ_URL is missing', () => {
    const { RABBITMQ_URL: _, ...rest } = base;
    const result = GatewayConfigSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it('fails when NODE_ENV is an unexpected value', () => {
    const result = GatewayConfigSchema.safeParse({ ...base, NODE_ENV: 'test' });
    expect(result.success).toBe(false);
  });

  it('coerces PORT from a string', () => {
    const result = GatewayConfigSchema.safeParse({ ...base, PORT: '4000' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(4000);
    }
  });
});
