/**
 * Differential-privacy noise sampling backed by the Web Crypto CSPRNG.
 *
 * Math.random() is a deterministic PRNG seeded from low-entropy state in V8,
 * so noise drawn from it is recoverable by an attacker — that defeats the
 * formal DP guarantee. All sampling here funnels through crypto.getRandomValues().
 *
 * Sampling functions return uniforms strictly in the open interval (0, 1).
 * The Laplace inverse-CDF transform `mu - b * sign(u - 0.5) * ln(1 - 2|u - 0.5|)`
 * diverges to +/- infinity at u in {0, 1}; we therefore re-sample on those edges
 * so noise is always finite.
 */

const UINT32_MAX_PLUS_ONE = 0x100000000;
const MAX_REJECTION_TRIES = 16;

/**
 * Returns a uniform random float strictly in the open interval (0, 1)
 * sourced from crypto.getRandomValues(). The probability of either
 * endpoint surfacing from a uniform 53-bit draw is ~1/2^53, but we still
 * reject the boundaries explicitly so callers can rely on (0, 1).
 */
export function secureUniform(): number {
  for (let attempt = 0; attempt < MAX_REJECTION_TRIES; attempt++) {
    // Build a 53-bit uniform using two 32-bit draws (the standard trick used
    // by V8/Firefox for Math.random, except seeded from the CSPRNG).
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    const hi = (buf[0] ?? 0) >>> 5; // 27 bits
    const lo = (buf[1] ?? 0) >>> 6; // 26 bits
    const value = (hi * 0x4000000 + lo) / 0x20000000000000; // 2^53
    if (value > 0 && value < 1) {
      return value;
    }
  }
  // Astronomically improbable in practice (~16 * 2^-53). Fallback to a
  // safe interior value so the caller never sees 0 or 1.
  return 0.5;
}

/**
 * Samples Laplace(mu, b) using inverse-CDF on a (0, 1) uniform.
 * Mean = mu, variance = 2 * b^2.
 *
 * @param mu     Location parameter.
 * @param b      Scale parameter (must be > 0). For (eps, 0)-DP on a query
 *               with sensitivity Delta, set b = Delta / eps.
 */
export function sampleLaplace(mu: number, b: number): number {
  if (!(b > 0) || !Number.isFinite(b)) {
    throw new Error('Laplace scale b must be a positive finite number');
  }
  const u = secureUniform();
  // u in (0, 1) so (u - 0.5) in (-0.5, 0.5) and (1 - 2|u-0.5|) in (0, 1].
  const centred = u - 0.5;
  const sign = centred === 0 ? 1 : Math.sign(centred);
  const magnitude = 1 - 2 * Math.abs(centred);
  // magnitude can be exactly 1 when u == 0.5; ln(1) = 0 -> noise = mu, that's fine.
  return mu - b * sign * Math.log(magnitude);
}

/**
 * Samples a Gaussian via Box-Muller using two independent (0, 1) uniforms.
 * Mean = mu, standard deviation = sigma.
 *
 * Useful for (eps, delta)-DP with the Gaussian mechanism. Caller is
 * responsible for choosing sigma = sqrt(2 * ln(1.25 / delta)) * Delta / eps.
 */
export function sampleGaussian(mu: number, sigma: number): number {
  if (!(sigma > 0) || !Number.isFinite(sigma)) {
    throw new Error('Gaussian sigma must be a positive finite number');
  }
  const u1 = secureUniform();
  const u2 = secureUniform();
  // u1 in (0, 1) so ln(u1) is finite and negative; the radicand is positive.
  const r = Math.sqrt(-2 * Math.log(u1));
  const theta = 2 * Math.PI * u2;
  return mu + sigma * r * Math.cos(theta);
}

/**
 * Adds Laplace noise to a numeric counter for (eps, 0)-DP.
 *
 * @param value       Raw counter value.
 * @param sensitivity L1 sensitivity of the query (typically 1 for counts).
 * @param epsilon     Privacy budget. Must be > 0.
 */
export function noisyCount(value: number, sensitivity: number, epsilon: number): number {
  if (!(epsilon > 0) || !Number.isFinite(epsilon)) {
    throw new Error('DP epsilon must be a positive finite number');
  }
  if (!(sensitivity > 0) || !Number.isFinite(sensitivity)) {
    throw new Error('DP sensitivity must be a positive finite number');
  }
  return value + sampleLaplace(0, sensitivity / epsilon);
}
