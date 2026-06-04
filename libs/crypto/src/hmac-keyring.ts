// SPDX-License-Identifier: MIT
//
// HMAC key-set ("keyring") for signed message verification with rotation.
//
// Audit Finding #10 — the server uses HMAC-SHA256 to sign and verify
// observation/collector messages. The previous model used a single static
// `HMAC_SERVER_KEY`. A keyring lets operators rotate without downtime:
//
//   - There is exactly one ACTIVE key; new signatures are always produced
//     with it.
//   - There are 0..N PREVIOUS keys retained for backwards-compatible
//     verification (e.g. messages signed before rotation are still valid
//     until their natural expiry).
//   - Verification is constant-time per key candidate via
//     `crypto.timingSafeEqual`. We never compare buffers of different lengths
//     because timingSafeEqual throws in that case; we early-reject mismatched
//     lengths.
//
// Operational notes:
//
//   - To rotate: prepend the current ACTIVE key to PREVIOUS, install the new
//     ACTIVE key, then redeploy. After all in-flight messages signed under
//     the oldest key have expired, prune the tail of PREVIOUS in a follow-up
//     rotation. See docs/security/HMAC-KEY-ROTATION.md.
//
//   - Keys are stored as 64-hex (32 raw bytes). Empty / malformed entries are
//     rejected at parse time so a misconfigured rollout fails loudly.
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface HmacKeyringConfig {
  /** 64-hex string. Required. */
  active: string;
  /** Comma-separated 64-hex strings. May be empty. */
  previous?: string | string[];
}

export interface HmacKeyMeta {
  /** Index in the keyring. 0 = active, 1.. = previous (newest first). */
  index: number;
  /** True when the key was the active key at verification time. */
  isActive: boolean;
}

export class HmacKeyring {
  private readonly active: Buffer;
  private readonly previous: Buffer[];

  constructor(cfg: HmacKeyringConfig) {
    this.active = parseHexKey(cfg.active, 'active');
    const prevList = normalisePrevious(cfg.previous);
    this.previous = prevList.map((k, i) => parseHexKey(k, `previous[${i}]`));
  }

  /** Sign a payload with the ACTIVE key. Returns a hex digest. */
  sign(payload: string | Buffer): string {
    return createHmac('sha256', this.active).update(payload).digest('hex');
  }

  /**
   * Verify a payload against the keyring. Returns key metadata on success,
   * `null` on failure. Constant-time per candidate; total time is linear in
   * (1 + |previous|), independent of WHICH key matched.
   */
  verify(payload: string | Buffer, signatureHex: string): HmacKeyMeta | null {
    if (!isHex(signatureHex) || signatureHex.length !== 64) return null;
    const provided = Buffer.from(signatureHex, 'hex');

    // Always run through every candidate so timing leaks no info about which
    // key (if any) matched. Track the match index but do not short-circuit.
    let matched: HmacKeyMeta | null = null;

    {
      const expected = createHmac('sha256', this.active).update(payload).digest();
      if (constTimeEq(expected, provided)) {
        matched = { index: 0, isActive: true };
      }
    }

    for (let i = 0; i < this.previous.length; i++) {
      const key = this.previous[i]!;
      const expected = createHmac('sha256', key).update(payload).digest();
      if (constTimeEq(expected, provided)) {
        // Only record the first match (active beats previous).
        if (matched == null) matched = { index: i + 1, isActive: false };
      }
    }
    return matched;
  }

  /** Number of candidate keys (active + previous). */
  size(): number {
    return 1 + this.previous.length;
  }
}

function parseHexKey(hex: string, label: string): Buffer {
  if (typeof hex !== 'string' || hex.length === 0) {
    throw new Error(`HMAC keyring: ${label} key is missing`);
  }
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`HMAC keyring: ${label} key must be 64 hex chars (32 bytes)`);
  }
  return Buffer.from(hex, 'hex');
}

function normalisePrevious(prev: string | string[] | undefined): string[] {
  if (prev == null) return [];
  if (Array.isArray(prev)) return prev.filter((p) => p.trim().length > 0);
  return prev
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function isHex(s: string): boolean {
  return /^[0-9a-fA-F]+$/.test(s);
}

function constTimeEq(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
