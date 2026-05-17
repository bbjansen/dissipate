import { describe, it, expect } from 'vitest';
import { generateHmacKey, importHmacKey, exportHmacKeyBytes, hmacHex, sha256Hex } from '../src/shared/crypto/hmac';

describe('hmacHex', () => {
  it('produces a 64-character hex string', async () => {
    const key = await generateHmacKey();
    const result = await hmacHex('test-input', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic for the same key and input', async () => {
    const key = await generateHmacKey();
    expect(await hmacHex('hello', key)).toBe(await hmacHex('hello', key));
  });

  it('produces different output for different inputs', async () => {
    const key = await generateHmacKey();
    expect(await hmacHex('alice', key)).not.toBe(await hmacHex('bob', key));
  });

  it('produces different output for the same input with different keys', async () => {
    const [k1, k2] = await Promise.all([generateHmacKey(), generateHmacKey()]);
    expect(await hmacHex('same-input', k1)).not.toBe(await hmacHex('same-input', k2));
  });
});

describe('sha256Hex', () => {
  it('produces a 64-character hex string', async () => {
    const result = await sha256Hex('hello world');
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('matches known SHA-256 value for empty string', async () => {
    expect(await sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
  });
});

describe('key round-trip', () => {
  it('export then re-import produces identical HMAC output', async () => {
    // generateHmacKey() returns extractable: false (ADR-006 — worker-side keys must not be extractable).
    // To test the storage round-trip, use an extractable key (as ConfigManager.getOrCreateHmacKeyBytes()
    // does) for export, then importHmacKey() for the worker-side non-extractable import.
    const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;
    const exportableKey = await crypto.subtle.generateKey(ALGORITHM, /* extractable */ true, ['sign']);
    const bytes = await exportHmacKeyBytes(exportableKey);
    const importedKey = await importHmacKey(bytes);
    // Both keys must produce the same HMAC output for the same input
    const expected = await hmacHex('test-value', exportableKey);
    const actual = await hmacHex('test-value', importedKey);
    expect(actual).toBe(expected);
    // importedKey is non-extractable per ADR-006
    await expect(crypto.subtle.exportKey('raw', importedKey)).rejects.toThrow();
  });
});
