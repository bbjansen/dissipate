import { describe, expect, it } from 'vitest';
import { XTokenCrypto } from '../../../src/app/modules/x-auth/x-token.crypto';

const KEY_HEX = '0'.repeat(64); // 32-byte zero key, valid for AES-256-GCM

function buildCrypto(): XTokenCrypto {
  const config = {
    getOrThrow: (k: string) => {
      if (k === 'X_TOKEN_ENCRYPTION_KEY') return KEY_HEX;
      throw new Error(`unexpected key ${k}`);
    },
  };
  return new XTokenCrypto(config as never);
}

describe('XTokenCrypto', () => {
  it('round-trips a token bundle through encrypt + decrypt', () => {
    const crypto = buildCrypto();
    const tokens = {
      access_token: 'access-abc',
      refresh_token: 'refresh-def',
      expires_at: 1_234_567_890,
    };
    const encoded = crypto.encryptTokens(tokens);
    expect(encoded.split(':')).toHaveLength(3);
    expect(crypto.decryptTokens(encoded)).toEqual(tokens);
  });

  it('produces a different ciphertext for the same plaintext (IV randomness)', () => {
    const crypto = buildCrypto();
    const tokens = { access_token: 'a', refresh_token: 'r', expires_at: 0 };
    const a = crypto.encryptTokens(tokens);
    const b = crypto.encryptTokens(tokens);
    expect(a).not.toBe(b);
  });

  it('rejects tampered ciphertext via GCM auth tag', () => {
    const crypto = buildCrypto();
    const encoded = crypto.encryptTokens({ access_token: 'a', refresh_token: 'r', expires_at: 0 });
    // Flip a bit in the ciphertext segment
    const parts = encoded.split(':');
    const ct = Buffer.from(parts[2]!, 'hex');
    ct[0] = (ct[0] ?? 0) ^ 0xff;
    parts[2] = ct.toString('hex');
    const tampered = parts.join(':');
    expect(() => crypto.decryptTokens(tampered)).toThrow();
  });
});
