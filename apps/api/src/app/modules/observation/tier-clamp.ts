import type { CollectorTier } from '../collector-auth/dto/collector-meta.dto';

/**
 * The maximum ADR-010 data-flow tier a collector is *allowed* to reach, derived
 * from its (subscription/trust) CollectorTier.
 *
 * The numeric data-flow tier is declared by the client, so it MUST be clamped
 * server-side: a `free`/unverified collector may upload individual pseudonymized
 * observations (tier 2) but must NOT be able to claim the aggregated / server-LLM
 * tier 3 — otherwise any self-enrolled key could drive paid enrichment.
 * `pro`/`analyst`/`enterprise` collectors may claim up to tier 3.
 */
export function maxDataTierForTrust(tier: CollectorTier): 2 | 3 {
  return tier === 'free' ? 2 : 3;
}

/**
 * Clamp a client-requested numeric data-flow tier (2 or 3) to what the
 * collector's trust level permits.
 */
export function clampTier(requested: 2 | 3, trust: CollectorTier): 2 | 3 {
  const max = maxDataTierForTrust(trust);
  return (requested < max ? requested : max) as 2 | 3;
}
