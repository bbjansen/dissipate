// SPDX-License-Identifier: MIT
//
// HMAC-with-pepper lookup hashing for collector API keys.
//
// Audit Finding #12 — the prior implementation stored sha256(api_key) and
// looked it up by SQL equality. Two problems:
//
//   1. SQL equality is not constant-time; on a leaked DB dump an attacker
//      can brute-force the api_key from sha256 alone (no per-row salt) by
//      iterating the 32-byte keyspace... but in fact the prior keys ARE
//      256-bit random tokens, so the practical break is via rainbow tables
//      ONLY if the same sha256 is precomputed.  Adding a server-side pepper
//      (HMAC) means an attacker also needs the pepper.
//
//   2. The lookup MAY leak via timing if the DB engine short-circuits on
//      mismatched prefix bytes. Replacing the lookup with a SECRET-KEYED
//      hash means an attacker who can submit candidate keys learns nothing
//      from a leaked DB dump unless they ALSO have the pepper.
//
// The peppered hash is a deterministic function of (pepper, raw_key) and
// thus lookup-friendly: we still query `WHERE api_key_lookup_hash = $1`
// (which is a constant-time comparison on a 32-byte hex column inside the
// index lookup at the DB level — but more importantly the value being
// compared is unrecoverable from a DB dump without the pepper).
import { createHmac } from 'node:crypto';

/**
 * Compute the lookup hash for `rawKey` using `pepper`. Returns a hex string.
 *
 * Throws if either input is missing or malformed (the function refuses to
 * silently produce a "no pepper" hash; defense-in-depth against
 * misconfiguration).
 */
export function computeApiKeyLookupHash(rawKey: string, pepper: string): string {
  if (typeof rawKey !== 'string' || rawKey.length === 0) {
    throw new Error('computeApiKeyLookupHash: rawKey is required');
  }
  if (typeof pepper !== 'string' || !/^[0-9a-fA-F]{64}$/.test(pepper)) {
    throw new Error('computeApiKeyLookupHash: pepper must be a 64-hex-char (32-byte) secret');
  }
  return createHmac('sha256', Buffer.from(pepper, 'hex')).update(rawKey, 'utf8').digest('hex');
}

/** Alias for symmetry with other crypto helpers. */
export const hashApiKeyLookup = computeApiKeyLookupHash;
