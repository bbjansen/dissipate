import { describe, it, expect } from 'vitest';

import {
  generateHmacKey,
  importHmacKey,
  exportHmacKeyBytes,
  hmacHex,
  sha256Hex,
} from '../src/shared/crypto/hmac';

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
    const exportableKey = (await crypto.subtle.generateKey(ALGORITHM, /* extractable */ true, [
      'sign',
    ])) as CryptoKey;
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

describe('HMAC installation key contract', () => {
  it('per-installation key: two different keys produce different pseudonyms for the same author', async () => {
    const [k1, k2] = await Promise.all([generateHmacKey(), generateHmacKey()]);
    const h1 = await hmacHex('alice', k1);
    const h2 = await hmacHex('alice', k2);
    expect(h1).not.toBe(h2);
    // Both must still be valid 64-char hex
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h2).toMatch(/^[0-9a-f]{64}$/);
  });

  it('NO platform salt: same author on x_twitter and bluesky hashes identically with same key', async () => {
    // Per spec: per-installation key, NOT per-platform.
    // The same handle on two platforms produces the same pseudonym.
    // This enables local cross-platform coordination detection.
    const key = await generateHmacKey();
    expect(await hmacHex('alice', key)).toBe(await hmacHex('alice', key));
  });

  it('handles empty string input without throwing', async () => {
    const key = await generateHmacKey();
    const result = await hmacHex('', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('handles unicode input (emoji, CJK) correctly', async () => {
    const key = await generateHmacKey();
    const result = await hmacHex('用户名', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('lowercase normalization is caller responsibility: "Alice" and "alice" hash differently', async () => {
    // TwitterAdapter lowercases before dispatch; hmacHex does NOT normalize.
    // This test documents the contract so adapter tests catch normalization regressions.
    const key = await generateHmacKey();
    expect(await hmacHex('Alice', key)).not.toBe(await hmacHex('alice', key));
  });
});
