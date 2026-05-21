import { SetMetadata } from '@nestjs/common';

/**
 * Rank tiers mapped to minimum trust_score thresholds.
 *
 * These must stay in sync with the dashboard TierGate component
 * and ADR-008 capability gating specification.
 */
export type RankTier = 'watcher' | 'scout' | 'hunter' | 'sentinel' | 'guardian';

export const RANK_THRESHOLDS: Record<RankTier, number> = {
  watcher:  0,
  scout:    0.3,
  hunter:   0.6,
  sentinel: 0.8,
  guardian:  0.95,
};

export const REQUIRED_TIER_KEY = 'requiredTier';

/**
 * Decorator that sets the minimum rank tier required to access an endpoint.
 * Must be used together with JwtAuthGuard (applied globally) so that
 * `request.user` is populated before the TierGuard evaluates.
 *
 * Usage:
 *   @RequiredTier('hunter')
 *   @Post('some-endpoint')
 *   handleSomething() { ... }
 */
export const RequiredTier = (tier: RankTier) => SetMetadata(REQUIRED_TIER_KEY, tier);
