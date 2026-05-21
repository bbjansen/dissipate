/**
 * Differential privacy noise injection using the Laplace mechanism.
 *
 * ADR-006 requires Laplace noise on engagement metrics BEFORE transmission.
 * Each metric receives independent noise drawn from Laplace(0, sensitivity/epsilon).
 */

/**
 * Apply Laplace noise to a numeric value using the inverse CDF method.
 *
 * @param value     - The true count to protect.
 * @param epsilon   - Privacy budget (smaller = more noise = more privacy).
 * @param sensitivity - Query sensitivity (default 1 for single count queries).
 * @returns Noised value, clamped to >= 0 and rounded to the nearest integer.
 */
export function laplaceNoise(
  value: number,
  epsilon: number,
  sensitivity: number = 1,
): number {
  const b = sensitivity / epsilon; // scale parameter
  const u = Math.random(); // uniform [0, 1)

  // Inverse CDF of the Laplace distribution centered at 0:
  //   noise = -b * sign(u - 0.5) * ln(1 - 2|u - 0.5|)
  const shift = u - 0.5;
  const noise = -b * Math.sign(shift) * Math.log(1 - 2 * Math.abs(shift));

  // Add noise, clamp to non-negative (counts can't be negative), round to integer
  return Math.max(0, Math.round(value + noise));
}
