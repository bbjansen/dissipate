import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, needsRehash, OWASP_SCRYPT_PARAMS } from '../src/password.js';

describe('hashPassword / verifyPassword', () => {
  it('produces a verifiable hash', async () => {
    const hash = await hashPassword('correct horse battery staple');
    expect(hash).toMatch(/^scrypt\$N=131072,r=8,p=1,dkLen=64\$/);
    const { ok, needsRehash } = await verifyPassword('correct horse battery staple', hash);
    expect(ok).toBe(true);
    expect(needsRehash).toBe(false);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('correct horse battery staple');
    const { ok } = await verifyPassword('wrong password', hash);
    expect(ok).toBe(false);
  });

  it('produces different hashes for the same plaintext (salt randomness)', async () => {
    const a = await hashPassword('correct horse battery staple');
    const b = await hashPassword('correct horse battery staple');
    expect(a).not.toBe(b);
  });

  it('verifies an existing weak hash and signals needsRehash', async () => {
    // Build a stored hash at the legacy parameters by hand (N=16384).
    // We use scrypt under the hood with the lower N, then assemble the PHC
    // string in the same format the parser accepts.
    const { scrypt, randomBytes } = await import('node:crypto');
    const salt = randomBytes(16);
    const derived = await new Promise<Buffer>((resolve, reject) => {
      scrypt(
        'legacy-password',
        salt,
        64,
        { N: 16384, r: 8, p: 1, maxmem: 256 * 16384 * 8 },
        (err, dk) => {
          if (err) reject(err);
          else resolve(dk);
        }
      );
    });
    const b64url = (b: Buffer) =>
      b.toString('base64').replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const stored = `scrypt$N=16384,r=8,p=1,dkLen=64$${b64url(salt)}$${b64url(derived)}`;

    const { ok, needsRehash } = await verifyPassword('legacy-password', stored);
    expect(ok).toBe(true);
    expect(needsRehash).toBe(true);
  });

  it('refuses to hash empty plaintext', async () => {
    await expect(hashPassword('')).rejects.toThrow();
  });

  it('returns ok=false for malformed stored hash', async () => {
    const { ok } = await verifyPassword('whatever', 'not-a-real-hash');
    expect(ok).toBe(false);
  });

  it('needsRehash() reports OWASP compliance correctly', () => {
    expect(needsRehash(OWASP_SCRYPT_PARAMS)).toBe(false);
    expect(needsRehash({ N: 16384, r: 8, p: 1, dkLen: 64 })).toBe(true);
    expect(needsRehash({ N: 131072, r: 8, p: 1, dkLen: 32 })).toBe(true);
  });
});
