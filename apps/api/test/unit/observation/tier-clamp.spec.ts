import { describe, it, expect } from 'vitest';
import { clampTier, maxDataTierForTrust } from '../../../src/app/modules/observation/tier-clamp';

describe('tier-clamp', () => {
  describe('maxDataTierForTrust', () => {
    it('caps free/unverified collectors at tier 2', () => {
      expect(maxDataTierForTrust('free')).toBe(2);
    });

    it('permits tier 3 for pro/analyst/enterprise collectors', () => {
      expect(maxDataTierForTrust('pro')).toBe(3);
      expect(maxDataTierForTrust('analyst')).toBe(3);
      expect(maxDataTierForTrust('enterprise')).toBe(3);
    });
  });

  describe('clampTier', () => {
    it('clamps a free collector claiming tier 3 down to tier 2', () => {
      expect(clampTier(3, 'free')).toBe(2);
    });

    it('leaves a free collector requesting tier 2 unchanged', () => {
      expect(clampTier(2, 'free')).toBe(2);
    });

    it('allows a trusted (pro) collector to reach tier 3', () => {
      expect(clampTier(3, 'pro')).toBe(3);
    });

    it('never elevates a requested tier 2 to tier 3, even for enterprise', () => {
      expect(clampTier(2, 'enterprise')).toBe(2);
    });
  });
});
