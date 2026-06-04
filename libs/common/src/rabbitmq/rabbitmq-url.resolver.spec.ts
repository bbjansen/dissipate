import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RabbitmqUrlResolver } from './rabbitmq-url.resolver';

const ENV_KEYS = [
  'RABBITMQ_API_URL',
  'RABBITMQ_API_USER',
  'RABBITMQ_API_PASSWORD',
  'RABBITMQ_HOST',
  'RABBITMQ_PORT',
  'RABBITMQ_VHOST',
  'RABBITMQ_URL',
] as const;

describe('RabbitmqUrlResolver', () => {
  const saved = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      saved.set(k, process.env[k]);
      delete process.env[k];
    }
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      const v = saved.get(k);
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  });

  it('prefers RABBITMQ_API_URL when set', () => {
    process.env.RABBITMQ_API_URL = 'amqp://api.example/vhost';
    expect(new RabbitmqUrlResolver().resolve()).toBe('amqp://api.example/vhost');
  });

  it('falls back to RABBITMQ_API_USER + PASSWORD when API_URL is absent', () => {
    process.env.RABBITMQ_API_USER = 'me';
    process.env.RABBITMQ_API_PASSWORD = 'p@ss/word';
    process.env.RABBITMQ_HOST = 'broker';
    process.env.RABBITMQ_PORT = '5672';
    process.env.RABBITMQ_VHOST = 'dissipate';
    const url = new RabbitmqUrlResolver().resolve();
    expect(url).toBe('amqp://me:p%40ss%2Fword@broker:5672/dissipate');
  });

  it('falls back to RABBITMQ_URL when user/password are not provided', () => {
    process.env.RABBITMQ_URL = 'amqp://legacy/admin';
    expect(new RabbitmqUrlResolver().resolve()).toBe('amqp://legacy/admin');
  });

  it('returns local default when nothing is configured', () => {
    expect(new RabbitmqUrlResolver().resolve()).toBe('amqp://guest:guest@localhost:5672');
  });
});
