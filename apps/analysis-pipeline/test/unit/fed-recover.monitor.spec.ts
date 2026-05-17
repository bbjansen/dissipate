import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FedRecoverMonitor } from '../../src/fed-recover/fed-recover.monitor';

const mockTriggerRollback = vi.fn();

const mockFedRecoverService = {
  triggerRollback: mockTriggerRollback,
} as never;

const ACTIVE_SNAPSHOT_ID = 'snap-current';

describe('FedRecoverMonitor', () => {
  let monitor: FedRecoverMonitor;

  beforeEach(() => {
    vi.clearAllMocks();
    monitor = new FedRecoverMonitor(mockFedRecoverService);
  });

  describe('evaluateRollback', () => {
    it('returns should_rollback=true and triggers rollback when F1 drops >5% AND quarantine rate >15%', async () => {
      mockTriggerRollback.mockResolvedValue(undefined);

      // F1 drops from 0.94 → 0.88: a 6% drop (exceeds 5% threshold)
      // Quarantine rate = 18% (exceeds 15% threshold)
      const result = await monitor.evaluateRollback({
        f1_score: 0.88,
        baseline_f1: 0.94,
        quarantine_rate_48h: 0.18,
        active_snapshot_id: ACTIVE_SNAPSHOT_ID,
      });

      expect(result.should_rollback).toBe(true);
      expect(result.reason).toMatch(/f1/i);
      expect(mockTriggerRollback).toHaveBeenCalledWith(ACTIVE_SNAPSHOT_ID);
    });

    it('returns should_rollback=false and does NOT trigger rollback when F1 drops only 3%', async () => {
      // F1 drops from 0.94 → 0.91: 3.2% drop (under 5% threshold)
      // Quarantine rate = 18% (over threshold, but F1 condition not met)
      const result = await monitor.evaluateRollback({
        f1_score: 0.91,
        baseline_f1: 0.94,
        quarantine_rate_48h: 0.18,
        active_snapshot_id: ACTIVE_SNAPSHOT_ID,
      });

      expect(result.should_rollback).toBe(false);
      expect(mockTriggerRollback).not.toHaveBeenCalled();
    });

    it('returns should_rollback=false and does NOT trigger rollback when F1 drops >5% but quarantine rate is only 12%', async () => {
      // F1 drops from 0.94 → 0.88: 6% drop (over threshold)
      // Quarantine rate = 12% (under 15% threshold)
      const result = await monitor.evaluateRollback({
        f1_score: 0.88,
        baseline_f1: 0.94,
        quarantine_rate_48h: 0.12,
        active_snapshot_id: ACTIVE_SNAPSHOT_ID,
      });

      expect(result.should_rollback).toBe(false);
      expect(mockTriggerRollback).not.toHaveBeenCalled();
    });
  });
});
