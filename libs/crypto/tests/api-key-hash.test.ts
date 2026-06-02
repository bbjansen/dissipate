import { describe, it, expect } from 'vitest';
import { computeApiKeyLookupHash } from '../src/api-key-hash.js';

const PEPPER = 'f'.repeat(64);
const OTHER_PEPPER = 'a'.repeat(64);

describe('computeApiKeyLookupHash', () => {
  it('returns a 64-char hex string', () => {
    const h = computeApiKeyLookupHash('raw-api-key-abc', PEPPER);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic for the same (pepper, key)', () => {
    const a = computeApiKeyLookupHash('raw-api-key-abc', PEPPER);
    const b = computeApiKeyLookupHash('raw-api-key-abc', PEPPER);
    expect(a).toBe(b);
  });

  it('produces a different hash for a different pepper', () => {
    const a = computeApiKeyLookupHash('raw-api-key-abc', PEPPER);
    const b = computeApiKeyLookupHash('raw-api-key-abc', OTHER_PEPPER);
    expect(a).not.toBe(b);
  });

  it('produces a different hash for a different raw key', () => {
    const a = computeApiKeyLookupHash('raw-api-key-abc', PEPPER);
    const b = computeApiKeyLookupHash('raw-api-key-xyz', PEPPER);
    expect(a).not.toBe(b);
  });

  it('rejects missing inputs', () => {
    expect(() => computeApiKeyLookupHash('', PEPPER)).toThrow();
    // @ts-expect-error testing runtime guard
    expect(() => computeApiKeyLookupHash(undefined, PEPPER)).toThrow();
    expect(() => computeApiKeyLookupHash('key', '')).toThrow();
    expect(() => computeApiKeyLookupHash('key', 'too-short')).toThrow();
    expect(() => computeApiKeyLookupHash('key', 'g'.repeat(64))).toThrow();
  });
});
