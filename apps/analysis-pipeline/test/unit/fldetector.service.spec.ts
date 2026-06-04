import { describe, it, expect } from 'vitest';
import { FLDetectorService } from '../../src/trust-scoring/fldetector.service';

function makeHistory(values: number[]): number[] {
  return values;
}

describe('FLDetectorService', () => {
  const service = new FLDetectorService();

  describe('isAnomaly', () => {
    it('returns false when the current signal is within 3 sigma', () => {
      // History: all 0.8; mean=0.8, std=0; current=0.8 → no anomaly
      const history = makeHistory(Array(20).fill(0.8));
      expect(service.isAnomaly(0.8, history)).toBe(false);
    });

    it('returns true when the current signal deviates > 3 sigma', () => {
      // History: mean ~0.8, std ~0.05; current=0.1 is > 3 sigma away
      const history = makeHistory([0.75, 0.8, 0.82, 0.78, 0.79, 0.81, 0.77, 0.83]);
      expect(service.isAnomaly(0.1, history)).toBe(true);
    });

    it('returns false when history has fewer than 2 values (no meaningful std)', () => {
      expect(service.isAnomaly(0.1, [0.8])).toBe(false);
    });
  });

  describe('shouldDecrementConsistency', () => {
    it('returns true when consecutiveAnomalies >= 3', () => {
      expect(service.shouldDecrementConsistency(3)).toBe(true);
    });

    it('returns false when consecutiveAnomalies < 3', () => {
      expect(service.shouldDecrementConsistency(2)).toBe(false);
    });
  });

  describe('decrementConsistencyScore', () => {
    it('decrements by 0.2 but never below 0', () => {
      expect(service.decrementConsistencyScore(0.5)).toBeCloseTo(0.3);
      expect(service.decrementConsistencyScore(0.1)).toBeCloseTo(0.0);
      expect(service.decrementConsistencyScore(0.0)).toBe(0.0);
    });
  });

  describe('shouldQuarantine', () => {
    it('returns true when trust_score < 0.05 sustained for > 7 days', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.04,
          days_below_threshold: 8,
          consecutive_anomalies: 0,
          acceptance_rate: 0.5,
        })
      ).toBe(true);
    });

    it('returns false when trust_score < 0.05 but only sustained 5 days', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.04,
          days_below_threshold: 5,
          consecutive_anomalies: 0,
          acceptance_rate: 0.5,
        })
      ).toBe(false);
    });

    it('returns false when 3+ anomalies but trust_score is healthy', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.3,
          days_below_threshold: 0,
          consecutive_anomalies: 3,
          acceptance_rate: 0.5,
        })
      ).toBe(false);
    });

    it('returns true when 3+ anomalies AND trust_score is degraded', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.04,
          days_below_threshold: 0,
          consecutive_anomalies: 3,
          acceptance_rate: 0.5,
        })
      ).toBe(true);
    });

    it('returns true when acceptance_rate < 0.02', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.3,
          days_below_threshold: 0,
          consecutive_anomalies: 0,
          acceptance_rate: 0.01,
        })
      ).toBe(true);
    });

    it('returns false when no quarantine condition is met', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.5,
          days_below_threshold: 0,
          consecutive_anomalies: 1,
          acceptance_rate: 0.5,
        })
      ).toBe(false);
    });
  });
});
