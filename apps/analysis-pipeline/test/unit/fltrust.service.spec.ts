import { describe, it, expect } from 'vitest';
import { FLTrustService, FeatureVector, TrustComponents, FRESHNESS_LAMBDA } from '../../src/trust-scoring/fltrust.service';

function vec(components: number[]): FeatureVector {
  return components as FeatureVector;
}

describe('FLTrustService', () => {
  const service = new FLTrustService();

  describe('cosineSimilarity', () => {
    it('returns 1.0 for identical non-zero vectors', () => {
      const v = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.cosineSimilarity(v, v)).toBeCloseTo(1.0);
    });

    it('returns 0.0 for orthogonal vectors', () => {
      const v1 = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const v2 = vec([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.cosineSimilarity(v1, v2)).toBeCloseTo(0.0);
    });

    it('returns 0.0 for a zero vector (safe division)', () => {
      const v1 = vec([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const v2 = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.cosineSimilarity(v1, v2)).toBe(0.0);
    });
  });

  describe('computeTrustSignal', () => {
    it('applies ReLU: returns 0 for negative cosine similarity', () => {
      // antiparallel vectors have cosine = -1
      const v  = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const ck = vec([-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.computeTrustSignal(v, ck)).toBe(0.0);
    });

    it('returns positive cosine for aligned vectors', () => {
      const v  = vec([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
      const ck = vec([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
      expect(service.computeTrustSignal(v, ck)).toBeCloseTo(1.0);
    });
  });

  describe('updateAcceptanceRate', () => {
    it('moves towards the trust signal with alpha=0.1', () => {
      // EMA: new = 0.1 * signal + 0.9 * old
      const updated = service.updateAcceptanceRate(0.5, 1.0);
      expect(updated).toBeCloseTo(0.1 * 1.0 + 0.9 * 0.5);
    });

    it('decays towards 0 when trust_signal is 0', () => {
      const updated = service.updateAcceptanceRate(0.8, 0.0);
      expect(updated).toBeCloseTo(0.9 * 0.8);
    });
  });

  describe('computeTrustScore', () => {
    it('returns weighted sum of all components (W1-W5 per ADR-008)', () => {
      const components: TrustComponents = {
        acceptance_rate: 0.8,
        consistency_score: 0.7,
        freshness_score: 0.9,
        unique_observation_ratio: 0.6,
        cross_validation_bonus: 0.5,
        days_since_last_contribution: 0,
      };

      const score = service.computeTrustScore(components);

      // W1=0.30, W2=0.22, W3=0.15, W4=0.13, W5=0.20, decay=0.01
      const expected =
        0.30 * 0.8
        + 0.22 * 0.7
        + 0.15 * 0.9
        + 0.13 * 0.6
        + 0.20 * 0.5
        - 0.01 * 0;

      expect(score).toBeCloseTo(expected);
    });

    it('clamps result to [0.0, 1.0] — does not exceed 1', () => {
      const components: TrustComponents = {
        acceptance_rate: 1.0,
        consistency_score: 1.0,
        freshness_score: 1.0,
        unique_observation_ratio: 1.0,
        cross_validation_bonus: 1.0,
        days_since_last_contribution: 0,
      };
      expect(service.computeTrustScore(components)).toBeLessThanOrEqual(1.0);
    });

    it('clamps result to [0.0, 1.0] — does not go below 0', () => {
      const components: TrustComponents = {
        acceptance_rate: 0.0,
        consistency_score: 0.0,
        freshness_score: 0.0,
        unique_observation_ratio: 0.0,
        cross_validation_bonus: 0.0,
        days_since_last_contribution: 1000,
      };
      expect(service.computeTrustScore(components)).toBeGreaterThanOrEqual(0.0);
    });
  });

  describe('computeFreshness', () => {
    it('returns 1.0 when days_since is 0 (just contributed)', () => {
      expect(service.computeFreshness(0)).toBeCloseTo(1.0);
    });

    it('decays to ~0.5 after ~7 days (lambda=0.1)', () => {
      const days7 = service.computeFreshness(7);
      // exp(-0.1 * 7) ≈ 0.4966
      expect(days7).toBeCloseTo(Math.exp(-FRESHNESS_LAMBDA * 7));
      expect(days7).toBeLessThan(0.55);
      expect(days7).toBeGreaterThan(0.45);
    });

    it('decays to near-zero after 30 days', () => {
      const days30 = service.computeFreshness(30);
      expect(days30).toBeLessThan(0.1);
    });

    it('treats negative days as 0', () => {
      expect(service.computeFreshness(-5)).toBeCloseTo(1.0);
    });
  });

  describe('computeCrossValidationBonus', () => {
    it('returns 0.5 (neutral) when overlap < 2', () => {
      expect(service.computeCrossValidationBonus(0.8, 0.5, 0)).toBe(0.5);
      expect(service.computeCrossValidationBonus(0.8, 0.5, 1)).toBe(0.5);
    });

    it('returns 1.0 when collector matches global exactly', () => {
      expect(service.computeCrossValidationBonus(0.7, 0.7, 10)).toBeCloseTo(1.0);
    });

    it('returns 0.0 when deviation is 1.0 (maximum disagreement)', () => {
      expect(service.computeCrossValidationBonus(1.0, 0.0, 5)).toBeCloseTo(0.0);
    });

    it('returns intermediate value for moderate deviation', () => {
      const bonus = service.computeCrossValidationBonus(0.6, 0.8, 10);
      // deviation = 0.2, bonus = 1 - 0.2 = 0.8
      expect(bonus).toBeCloseTo(0.8);
    });
  });
});
