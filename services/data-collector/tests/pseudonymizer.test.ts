import { describe, it, expect } from 'vitest';
import {
  generateHmacKey,
  importHmacKey,
  hmacHex,
  sha256Hex,
  exportKeyBytes,
} from '../src/pipeline/pseudonymizer.js';

describe('pseudonymizer', () => {
  it('sha256Hex matches known output', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('hmacHex produces 64-char hex', () => {
    const key = Buffer.alloc(32, 0xab);
    const result = hmacHex('hello', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hmacHex lowercases input', () => {
    const key = Buffer.alloc(32, 0xab);
    expect(hmacHex('ABC', key)).toBe(hmacHex('abc', key));
  });

  it('generates 32-byte key', () => {
    expect(generateHmacKey()).toHaveLength(32);
  });

  it('round-trips key export/import', () => {
    const original = generateHmacKey();
    const reimported = importHmacKey(exportKeyBytes(original));
    expect(hmacHex('test', reimported)).toBe(hmacHex('test', original));
  });
});
