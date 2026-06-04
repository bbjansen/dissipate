// SPDX-License-Identifier: MIT
//
// Password hashing using Node's built-in scrypt.
//
// Audit Finding #11: the project's prior scrypt parameters (N=16384) sit below
// the OWASP recommendation (N=131072, r=8, p=1, dkLen=64). This module:
//
//   1. produces NEW hashes at the OWASP minimum and encodes the parameters
//      into the stored string so future tightenings remain backward-compatible
//   2. parses any stored parameter set on verify, allowing existing weaker
//      hashes to keep verifying until the user next logs in
//   3. exposes `needsRehash()` so the login flow can opportunistically upgrade
//      old hashes to the current minimum on successful login.
//
// Storage format (PHC-style, single-line ASCII):
//
//     scrypt$N=<int>,r=<int>,p=<int>,dkLen=<int>$<salt-b64>$<hash-b64>
//
// All fields are base64url-encoded without padding. Parameters are written in
// a stable order; the parser tolerates whitespace.
//
// Threat model: an attacker has the stored hash and the public algorithm
// parameters. They DO NOT have the salt-of-pepper. The 64-byte derived key,
// 16-byte salt, and N=131072 cost factor make brute force impractical for
// strong passwords on consumer hardware (~100ms per try on modern CPUs).
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

interface ScryptOpts {
  N: number;
  r: number;
  p: number;
  maxmem: number;
}

// Hand-rolled promisify so the options-arg overload is preserved (the type
// returned by `util.promisify(scrypt)` drops the optional-options overload
// in @types/node, producing a misleading TS2554 at call sites).
function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOpts
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export interface ScryptParams {
  /** CPU/memory cost. Power of two. OWASP min 2^17 = 131072. */
  N: number;
  /** Block size. OWASP recommends 8. */
  r: number;
  /** Parallelisation factor. OWASP recommends 1. */
  p: number;
  /** Derived key length in bytes. OWASP recommends 64. */
  dkLen: number;
}

export const OWASP_SCRYPT_PARAMS: ScryptParams = Object.freeze({
  N: 131072,
  r: 8,
  p: 1,
  dkLen: 64,
});

const SALT_BYTES = 16;
// Node's default scrypt maxmem is 32 MiB which is insufficient for N=131072.
// Memory ≈ 128 * N * r bytes; we add a small safety multiplier.
const SCRYPT_MAXMEM = 256 * OWASP_SCRYPT_PARAMS.N * OWASP_SCRYPT_PARAMS.r;

/** Produce a fresh hash at OWASP-minimum parameters. */
export async function hashPassword(plaintext: string): Promise<string> {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('hashPassword: plaintext must be a non-empty string');
  }
  const salt = randomBytes(SALT_BYTES);
  const params = OWASP_SCRYPT_PARAMS;
  const maxmem = scryptMaxmemFor(params);
  const derived = await scryptAsync(plaintext, salt, params.dkLen, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem,
  });

  return formatPhc(params, salt, derived);
}

export interface VerifyResult {
  ok: boolean;
  /** True when verification succeeded AND the stored params are below OWASP min. */
  needsRehash: boolean;
}

/**
 * Verify a plaintext against a stored hash. Backwards-compatible with weaker
 * parameter sets: if the stored hash encodes lower N/r/p/dkLen, we still verify
 * with those params and signal `needsRehash=true` so callers can upgrade.
 */
export async function verifyPassword(plaintext: string, stored: string): Promise<VerifyResult> {
  let parsed: { params: ScryptParams; salt: Buffer; hash: Buffer };
  try {
    parsed = parsePhc(stored);
  } catch {
    return { ok: false, needsRehash: false };
  }
  const { params, salt, hash } = parsed;
  const maxmem = scryptMaxmemFor(params);
  const derived = await scryptAsync(plaintext, salt, params.dkLen, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem,
  });

  // Constant-time equality. Length mismatch implies a corrupted stored hash
  // (the parser already validated dkLen=hash.length), but be defensive.
  if (derived.length !== hash.length) return { ok: false, needsRehash: false };
  const ok = timingSafeEqual(derived, hash);
  return { ok, needsRehash: ok && needsRehash(params) };
}

/** True when params are below the OWASP-recommended floor. */
export function needsRehash(params: ScryptParams): boolean {
  return (
    params.N < OWASP_SCRYPT_PARAMS.N ||
    params.r < OWASP_SCRYPT_PARAMS.r ||
    params.p < OWASP_SCRYPT_PARAMS.p ||
    params.dkLen < OWASP_SCRYPT_PARAMS.dkLen
  );
}

function scryptMaxmemFor(params: ScryptParams): number {
  // Always at least SCRYPT_MAXMEM (covers OWASP params); for stronger params,
  // scale linearly with cost.
  const need = 256 * params.N * params.r;
  return Math.max(SCRYPT_MAXMEM, need);
}

function formatPhc(params: ScryptParams, salt: Buffer, hash: Buffer): string {
  const paramStr = `N=${params.N},r=${params.r},p=${params.p},dkLen=${params.dkLen}`;
  return `scrypt$${paramStr}$${b64url(salt)}$${b64url(hash)}`;
}

function parsePhc(stored: string): { params: ScryptParams; salt: Buffer; hash: Buffer } {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt') {
    throw new Error('invalid scrypt hash');
  }
  const params = parseParams(parts[1]!);
  const salt = fromB64url(parts[2]!);
  const hash = fromB64url(parts[3]!);
  if (hash.length !== params.dkLen) {
    throw new Error('invalid scrypt hash: dkLen does not match digest length');
  }
  if (salt.length < 8) {
    throw new Error('invalid scrypt hash: salt is too short');
  }
  return { params, salt, hash };
}

function parseParams(s: string): ScryptParams {
  const kv: Record<string, number> = {};
  for (const pair of s.split(',')) {
    const [k, v] = pair.split('=');
    if (k == null || v == null) throw new Error('invalid scrypt params');
    const n = Number.parseInt(v, 10);
    if (!Number.isFinite(n) || n <= 0) throw new Error('invalid scrypt params');
    kv[k.trim()] = n;
  }
  const N = kv['N'];
  const r = kv['r'];
  const p = kv['p'];
  const dkLen = kv['dkLen'];
  if (N == null || r == null || p == null || dkLen == null) {
    throw new Error('invalid scrypt params: missing N/r/p/dkLen');
  }
  if ((N & (N - 1)) !== 0) throw new Error('invalid scrypt params: N must be a power of 2');
  return { N, r, p, dkLen };
}

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function fromB64url(s: string): Buffer {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}
