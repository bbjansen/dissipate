import { describe, expect, it, vi } from 'vitest';
import { ObservationInputChecker } from '../../../src/app/modules/observation/ingestion/observation-input.checker';

function build(overrides: Partial<{ valid: any; spend: any; dedup: any }> = {}) {
  const validator = {
    validate: vi.fn().mockReturnValue(overrides.valid ?? { valid: true }),
  };
  const dedupChecker = {
    check: vi
      .fn()
      .mockResolvedValue(overrides.dedup ?? { isDuplicate: false, contentHash: 'hash' }),
  };
  const epsilonBudget = {
    spend: vi.fn().mockResolvedValue(
      overrides.spend ?? {
        allowed: true,
        epsilonSpentAfter: 1,
        epsilonCap: 5,
        retryAfterSeconds: 60,
      }
    ),
  };
  const metrics = { incObservationsRejected: vi.fn() };
  return {
    checker: new ObservationInputChecker(
      validator as never,
      dedupChecker as never,
      epsilonBudget as never,
      metrics as never
    ),
    validator,
    dedupChecker,
    epsilonBudget,
    metrics,
  };
}

const ITEM = {
  platform: 'x',
  platform_author_id: 'a',
  platform_post_id: 'p',
  dp_epsilon: 1,
} as never;

describe('ObservationInputChecker', () => {
  it('returns pass + contentHash + isDuplicate when all three gates accept', async () => {
    const { checker } = build();
    const result = await checker.check(ITEM, { collectorId: 'col-1' });
    expect(result.outcome).toBe('pass');
    if (result.outcome === 'pass') {
      expect(result.contentHash).toBe('hash');
      expect(result.isDuplicate).toBe(false);
    }
  });

  it('returns rejected when the validator fails', async () => {
    const { checker, epsilonBudget, dedupChecker } = build({
      valid: { valid: false, rejection_code: 'DP_EPSILON_MISSING' },
    });
    const result = await checker.check(ITEM, { collectorId: 'col-1' });
    expect(result.outcome).toBe('rejected');
    expect(epsilonBudget.spend).not.toHaveBeenCalled();
    expect(dedupChecker.check).not.toHaveBeenCalled();
  });

  it('throws EpsilonBudgetExhaustedException when budget is exhausted', async () => {
    const { checker, metrics } = build({
      spend: { allowed: false, epsilonSpentAfter: 5, epsilonCap: 5, retryAfterSeconds: 3600 },
    });
    await expect(checker.check(ITEM, { collectorId: 'col-1' })).rejects.toThrow();
    expect(metrics.incObservationsRejected).toHaveBeenCalledWith('budget_exhausted');
  });
});
