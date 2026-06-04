// SPDX-License-Identifier: MIT
//
// Differential privacy noise sampling — Laplace mechanism.
//
// Audit Finding #13 + ADR-006: the project specifies the Laplace mechanism
// (not Gaussian) for adding noise to behavioural features and text-embedding
// vectors. The Laplace mechanism with scale parameter b = Δf / ε satisfies
// (ε, 0)-differential privacy for a function f with L1 sensitivity Δf.
// (Dwork & Roth, "The Algorithmic Foundations of Differential Privacy",
// §3.3.) Gaussian noise satisfies only (ε, δ)-DP and is therefore strictly
// weaker than Laplace at δ = 0.
//
// Sampling: a Laplace(0, b) variate is generated via inverse-transform from a
// uniform U ∈ (-1/2, 1/2) using
//
//     X = -b · sign(U) · ln(1 - 2|U|)
//
// We pull U from a cryptographically-secure RNG (`crypto.randomBytes`) by
// default so the noise is unpredictable to an adversary. Callers MAY supply
// their own RNG (e.g. for tests with a seeded PRNG) by passing a `LaplaceRng`.
//
// NOTE: this helper is for SERVER-SIDE use only (e.g. test fixtures, server
// validation, batch utilities). Per ADR-006 the production noise application
// MUST happen on-device in the extension before transmission. The presence of
// this module does NOT imply server-side noising of live data; see
// docs/security/EMBEDDING-DP-MIGRATION.md.
import { randomBytes } from 'node:crypto';

/** A pluggable uniform sampler returning a value in [0, 1). */
export interface LaplaceRng {
  next(): number;
}

/** Default RNG — `crypto.randomBytes(4)` → 32-bit uniform in [0, 1). */
const cryptoRng: LaplaceRng = {
  next(): number {
    // randomBytes(4) is uniform on [0, 2^32); divide to get [0, 1).
    return randomBytes(4).readUInt32BE(0) / 0x1_0000_0000;
  },
};

/** Laplace scale `b` for L1 sensitivity `sensitivity` and budget `epsilon`. */
export function laplaceScale(sensitivity: number, epsilon: number): number {
  if (!(sensitivity > 0) || !Number.isFinite(sensitivity)) {
    throw new Error(
      `laplaceScale: sensitivity must be a positive finite number (got ${sensitivity})`
    );
  }
  if (!(epsilon > 0) || !Number.isFinite(epsilon)) {
    throw new Error(`laplaceScale: epsilon must be a positive finite number (got ${epsilon})`);
  }
  return sensitivity / epsilon;
}

/**
 * Sample a single Laplace(0, b) variate.
 *
 * Uses inverse-transform sampling from a uniform on (-1/2, 1/2). We squeeze
 * the raw uniform AWAY from 0 by ε_machine so `log(1 - 2|U|)` is finite even
 * at the extreme tail.
 */
export function laplaceSample(scale: number, rng: LaplaceRng = cryptoRng): number {
  if (!(scale > 0) || !Number.isFinite(scale)) {
    throw new Error(`laplaceSample: scale must be a positive finite number (got ${scale})`);
  }
  // Map [0,1) -> (-1/2, 1/2). Reserve 0 and 0.5 to avoid log(0).
  let u = rng.next() - 0.5;
  // Clamp into the open interval (-1/2, 1/2) by a tiny ε.
  const eps = 2 ** -52;
  if (u >= 0.5 - eps) u = 0.5 - eps;
  if (u <= -0.5 + eps) u = -0.5 + eps;
  const sign = u >= 0 ? 1 : -1;
  return -scale * sign * Math.log(1 - 2 * Math.abs(u));
}

/**
 * Add Laplace(0, sensitivity/epsilon) noise to a single scalar value.
 */
export function laplaceNoise(
  value: number,
  sensitivity: number,
  epsilon: number,
  rng: LaplaceRng = cryptoRng
): number {
  return value + laplaceSample(laplaceScale(sensitivity, epsilon), rng);
}

/**
 * Add independent Laplace noise to each component of a vector. The same
 * (sensitivity, epsilon) is applied per-component; total epsilon spent by
 * sequential composition is dim · epsilon, which is what callers must
 * account for against the per-collector daily budget.
 */
export function laplaceNoiseVector(
  vector: readonly number[],
  sensitivity: number,
  epsilon: number,
  rng: LaplaceRng = cryptoRng
): number[] {
  const scale = laplaceScale(sensitivity, epsilon);
  const out = new Array<number>(vector.length);
  for (let i = 0; i < vector.length; i++) {
    out[i] = vector[i]! + laplaceSample(scale, rng);
  }
  return out;
}
