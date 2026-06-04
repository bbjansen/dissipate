import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RabbitmqSigningKeyLoader } from './rabbitmq-signing-key.loader';

const ENV_KEYS = ['MQ_SIGNING_KEY', 'MQ_SIGNING_REQUIRED'] as const;

describe('RabbitmqSigningKeyLoader', () => {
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

  it('decodes a hex-encoded key and exposes a stable short id', () => {
    process.env.MQ_SIGNING_KEY = '00112233445566778899aabbccddeeff';
    const loader = new RabbitmqSigningKeyLoader();
    expect(loader.key?.toString('hex')).toBe('00112233445566778899aabbccddeeff');
    expect(loader.keyId).toHaveLength(8);
    expect(loader.required).toBe(true);
  });

  it('treats short non-hex values as UTF-8 bytes', () => {
    process.env.MQ_SIGNING_KEY = 'dev-secret';
    const loader = new RabbitmqSigningKeyLoader();
    expect(loader.key?.toString('utf-8')).toBe('dev-secret');
  });

  it('flags missing key without throwing when signing is required', () => {
    process.env.MQ_SIGNING_REQUIRED = 'true';
    const loader = new RabbitmqSigningKeyLoader();
    expect(loader.key).toBeNull();
    expect(loader.required).toBe(true);
    expect(loader.keyId).toBe('');
  });

  it('honours MQ_SIGNING_REQUIRED=false as disabled', () => {
    process.env.MQ_SIGNING_REQUIRED = 'false';
    const loader = new RabbitmqSigningKeyLoader();
    expect(loader.required).toBe(false);
  });
});
