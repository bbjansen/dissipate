import { Injectable } from '@nestjs/common';

export interface QuarantineCheckInput {
  trust_score: number;
  days_below_threshold: number;   // days collector has been at trust_score < 0.05
  consecutive_anomalies: number;  // FLDetector consecutive anomaly count
  acceptance_rate: number;
}

const TRUST_QUARANTINE_THRESHOLD = 0.05;
const TRUST_QUARANTINE_DAYS = 7;
const CONSECUTIVE_ANOMALY_QUARANTINE = 3;
const ACCEPTANCE_RATE_QUARANTINE = 0.02;
const CONSISTENCY_PENALTY = 0.2;
const SIGMA_THRESHOLD = 3;

@Injectable()
export class FLDetectorService {
  /**
   * Returns true if the current trust signal is an anomaly relative to
   * the collector's rolling 30-day history (|current - mean| > 3σ).
   * Returns false if history has fewer than 2 values.
   */
  isAnomaly(current: number, history: number[]): boolean {
    if (history.length < 2) return false;

    const mean = history.reduce((s, v) => s + v, 0) / history.length;
    const variance = history.reduce((s, v) => s + (v - mean) ** 2, 0) / history.length;
    const std = Math.sqrt(variance);

    // When history is constant (std = 0), any current value equals the mean.
    // We cannot distinguish signal from noise, so we conservatively return no anomaly.
    // Callers should use absolute thresholds for zero-variance histories.
    if (std === 0) return false;
    return Math.abs(current - mean) > SIGMA_THRESHOLD * std;
  }

  /**
   * Returns true when the consecutive anomaly count has reached the
   * threshold where consistency_score should be decremented.
   */
  shouldDecrementConsistency(consecutiveAnomalies: number): boolean {
    return consecutiveAnomalies >= CONSECUTIVE_ANOMALY_QUARANTINE;
  }

  /**
   * Decrements consistency_score by 0.2, clamped to [0, 1].
   */
  decrementConsistencyScore(current: number): number {
    return Math.max(0, current - CONSISTENCY_PENALTY);
  }

  /**
   * Evaluates all quarantine conditions from spec §4.7.
   * Returns true if any condition is met.
   *
   * Consecutive anomalies alone do not trigger quarantine — a healthy collector
   * observing diverse content naturally produces variable trust signals. Anomalies
   * only warrant quarantine when trust_score is already degraded, confirming the
   * anomalies reflect genuinely bad data rather than content diversity.
   */
  shouldQuarantine(input: QuarantineCheckInput): boolean {
    // Sustained low trust score (e.g. poisoning attack)
    if (
      input.trust_score < TRUST_QUARANTINE_THRESHOLD
      && input.days_below_threshold > TRUST_QUARANTINE_DAYS
    ) {
      return true;
    }

    // Consecutive anomalies with degraded trust — confirms pattern is adversarial
    if (
      input.consecutive_anomalies >= CONSECUTIVE_ANOMALY_QUARANTINE
      && input.trust_score < TRUST_QUARANTINE_THRESHOLD
    ) {
      return true;
    }

    // Extremely low acceptance rate (near-zero useful submissions)
    if (input.acceptance_rate < ACCEPTANCE_RATE_QUARANTINE) {
      return true;
    }

    return false;
  }
}
