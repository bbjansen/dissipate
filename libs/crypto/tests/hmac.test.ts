import { describe, it, expect } from 'vitest';
import { pseudonymize, pseudonymizeBatch } from '../src/index.js';

const KEY = 'a'.repeat(64);  // 32-byte hex key for testing

describe('pseudonymize', () => {
  it('returns 64-char lowercase hex', async () => {
    const result = await pseudonymize('user_12345', KEY);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('same input + key produces same output (deterministic)', async () => {
    const a = await pseudonymize('user_12345', KEY);
    const b = await pseudonymize('user_12345', KEY);
    expect(a).toBe(b);
  });

  it('different keys produce different pseudonyms', async () => {
    const key2 = 'b'.repeat(64);
    const a = await pseudonymize('user_12345', KEY);
    const b = await pseudonymize('user_12345', key2);
    expect(a).not.toBe(b);
  });

  it('pseudonymizeBatch handles empty array', async () => {
    const results = await pseudonymizeBatch([], KEY);
    expect(results).toEqual([]);
  });

  it('pseudonymizeBatch returns same length as input', async () => {
    const inputs = ['a', 'b', 'c'];
    const results = await pseudonymizeBatch(inputs, KEY);
    expect(results).toHaveLength(3);
  });
});
