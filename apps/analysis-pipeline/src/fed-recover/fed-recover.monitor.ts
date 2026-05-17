import { Injectable } from '@nestjs/common';
import { FedRecoverService } from './fed-recover.service';

/**
 * Thresholds from spec §8.3:
 * - F1 must drop more than 5% relative drop compared to baseline
 * - Quarantine rate must exceed 15% sustained over the last 48 hours
 * Both conditions must hold simultaneously before automatic rollback fires.
 */
const F1_DROP_THRESHOLD = 0.05;          // 5% relative drop
const QUARANTINE_RATE_THRESHOLD = 0.15;  // 15%

export interface RollbackEvaluationInput {
  /** Current model F1 score on the validation set */
  f1_score: number;
  /** Baseline F1 score when the current model was activated */
  baseline_f1: number;
  /** Fraction of collectors quarantined over the last 48 hours */
  quarantine_rate_48h: number;
  /** ID of the currently active model snapshot to roll back */
  active_snapshot_id: string;
}

export interface RollbackEvaluationResult {
  should_rollback: boolean;
  reason: string;
}

@Injectable()
export class FedRecoverMonitor {
  constructor(private readonly fedRecoverService: FedRecoverService) {}

  /**
   * Evaluates whether automatic rollback conditions are met (spec §8.3).
   *
   * Rollback fires when BOTH of the following are true:
   *   1. f1_score has dropped more than 5% below baseline_f1
   *   2. quarantine_rate_48h exceeds 15%
   *
   * If conditions are met, triggers rollback via FedRecoverService and returns
   * `{ should_rollback: true, reason }`. Otherwise returns `{ should_rollback: false }`.
   */
  async evaluateRollback(
    input: RollbackEvaluationInput,
  ): Promise<RollbackEvaluationResult> {
    const f1DropRatio = input.baseline_f1 > 0
      ? (input.baseline_f1 - input.f1_score) / input.baseline_f1
      : 0;
    const f1DropExceeded = f1DropRatio > F1_DROP_THRESHOLD;
    const quarantineRateExceeded = input.quarantine_rate_48h > QUARANTINE_RATE_THRESHOLD;

    if (f1DropExceeded && quarantineRateExceeded) {
      const reason =
        `Automatic rollback triggered: f1_score dropped ${(f1DropRatio * 100).toFixed(1)}% ` +
        `relative to baseline (${input.baseline_f1.toFixed(3)} → ${input.f1_score.toFixed(3)}, threshold ${F1_DROP_THRESHOLD * 100}%) ` +
        `AND quarantine_rate_48h ${(input.quarantine_rate_48h * 100).toFixed(1)}% ` +
        `exceeds threshold ${QUARANTINE_RATE_THRESHOLD * 100}%`;

      await this.fedRecoverService.triggerRollback(input.active_snapshot_id);

      return { should_rollback: true, reason };
    }

    const reason = !f1DropExceeded
      ? `F1 drop ${(f1DropRatio * 100).toFixed(1)}% relative is below the ${F1_DROP_THRESHOLD * 100}% threshold`
      : `Quarantine rate ${(input.quarantine_rate_48h * 100).toFixed(1)}% is below the ${QUARANTINE_RATE_THRESHOLD * 100}% threshold`;

    return { should_rollback: false, reason };
  }
}
