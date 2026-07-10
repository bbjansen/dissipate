/**
 * Applies Laplace differential-privacy noise to a `StoredObservation`'s
 * engagement metrics before transmission (ADR-006).
 *
 * This module imports the CSPRNG-backed primitive from `shared/crypto/dp-noise`
 * and wires it to the per-field semantics required by the observations pipeline.
 * Do NOT import `background/dp-noise` — that is a legacy duplicate retained
 * only until Phase 8 cleanup.
 */

import { noisyCount } from '../../shared/crypto/dp-noise';

import type { StoredObservation } from './types';

/**
 * Default differential-privacy budget spent per observation's engagement
 * counters (ADR-006). Must sit in the backend DTO's accepted range [0.1, 10.0];
 * 1.0 is the standard balance of privacy vs. utility. The value actually spent
 * is recorded on each observation as `dp_epsilon` so the stored value equals
 * the uploaded value.
 */
export const DEFAULT_DP_EPSILON = 1.0;

/**
 * Returns a copy of `obs` with Laplace noise applied to all six engagement
 * counters.  The noised values are clamped to >= 0 and rounded to the nearest
 * integer by `noisyCount`.
 *
 * @param obs       Stored observation (unmodified — a new object is returned).
 * @param epsilon   Privacy budget (smaller = more noise = more privacy).
 *                  Callers should pass `DEFAULT_DP_EPSILON` from `background/types`.
 * @param sensitivity  L1 sensitivity of each count query (default 1).
 */
export function applyEngagementNoise(
  obs: StoredObservation,
  epsilon: number,
  sensitivity: number = 1
): StoredObservation {
  return {
    ...obs,
    likes: Math.max(0, Math.round(noisyCount(obs.likes, sensitivity, epsilon))),
    reposts: Math.max(0, Math.round(noisyCount(obs.reposts, sensitivity, epsilon))),
    replies: Math.max(0, Math.round(noisyCount(obs.replies, sensitivity, epsilon))),
    quotes: Math.max(0, Math.round(noisyCount(obs.quotes, sensitivity, epsilon))),
    views: Math.max(0, Math.round(noisyCount(obs.views, sensitivity, epsilon))),
    bookmarks: Math.max(0, Math.round(noisyCount(obs.bookmarks, sensitivity, epsilon))),
  };
}
