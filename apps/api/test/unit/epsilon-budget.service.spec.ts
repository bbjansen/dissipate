// apps/api/test/unit/epsilon-budget.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EpsilonBudgetService } from '../../src/app/modules/observation/budget/epsilon-budget.service';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

function buildDb(
  spendRows: Array<{ epsilon_spent: string; epsilon_cap: string }>,
  snapshotSpent = 0,
  snapshotCap = 5
) {
  // The service issues two distinct execute() calls:
  //   1) the INSERT ... ON CONFLICT ... RETURNING (spend attempt)
  //   2) (on denial) a SELECT for the snapshot
  // We pop from a queue and treat the first execute call as the spend, any
  // subsequent as snapshot. Tests that mutate the queue do so before .spend().
  const queue: Array<{ rows: any[] }> = [];
  queue.push({ rows: spendRows });
  // snapshot fallback
  queue.push({
    rows: [{ epsilon_spent: String(snapshotSpent), effective_cap: String(snapshotCap) }],
  });

  return {
    execute: vi.fn().mockImplementation(async () => queue.shift() ?? { rows: [] }),
  };
}

function buildConfig(cap: number | string | undefined) {
  return { get: vi.fn().mockReturnValue(cap) };
}

describe('EpsilonBudgetService', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('records spend and returns allowed=true when under the cap', async () => {
    const db = buildDb([{ epsilon_spent: '1.0', epsilon_cap: '5.0' }]);
    const svc = new EpsilonBudgetService(db as any, buildConfig(5.0) as any);
    const res = await svc.spend(ZERO_UUID, 1.0);
    expect(res.allowed).toBe(true);
    expect(res.epsilonSpentAfter).toBe(1.0);
    expect(res.epsilonCap).toBe(5.0);
    expect(res.retryAfterSeconds).toBeGreaterThan(0);
    expect(res.retryAfterSeconds).toBeLessThanOrEqual(86400);
  });

  it('returns allowed=false when the cap would be exceeded', async () => {
    // The INSERT ... RETURNING yields zero rows when the WHERE clause fails.
    const db = buildDb([], 4.5, 5.0);
    const svc = new EpsilonBudgetService(db as any, buildConfig('5.0') as any);
    const res = await svc.spend(ZERO_UUID, 1.0);
    expect(res.allowed).toBe(false);
    expect(res.epsilonSpentAfter).toBe(4.5);
    expect(res.epsilonCap).toBe(5.0);
  });

  it('coerces a string DP_EPSILON_DAILY_CAP into a number', async () => {
    const db = buildDb([{ epsilon_spent: '0.5', epsilon_cap: '2.5' }]);
    const svc = new EpsilonBudgetService(db as any, buildConfig('2.5') as any);
    const res = await svc.spend(ZERO_UUID, 0.5);
    expect(res.allowed).toBe(true);
    expect(res.epsilonCap).toBe(2.5);
  });

  it('rejects a non-positive epsilon', async () => {
    const svc = new EpsilonBudgetService(buildDb([]) as any, buildConfig(5) as any);
    await expect(svc.spend(ZERO_UUID, 0)).rejects.toThrow();
    await expect(svc.spend(ZERO_UUID, -1)).rejects.toThrow();
    await expect(svc.spend(ZERO_UUID, Number.POSITIVE_INFINITY)).rejects.toThrow();
  });

  it('rejects construction with an invalid cap', () => {
    expect(
      () => new EpsilonBudgetService(buildDb([]) as any, buildConfig(undefined) as any)
    ).toThrow();
    expect(() => new EpsilonBudgetService(buildDb([]) as any, buildConfig(-1) as any)).toThrow();
    expect(() => new EpsilonBudgetService(buildDb([]) as any, buildConfig('NaN') as any)).toThrow();
  });

  it('getSnapshot returns remaining = cap - spent', async () => {
    const db = {
      execute: vi.fn().mockResolvedValueOnce({
        rows: [{ epsilon_spent: '2.0', effective_cap: '5.0' }],
      }),
    };
    const svc = new EpsilonBudgetService(db as any, buildConfig(5) as any);
    const snap = await svc.getSnapshot(ZERO_UUID);
    expect(snap.epsilonSpent).toBe(2.0);
    expect(snap.epsilonCap).toBe(5.0);
    expect(snap.epsilonRemaining).toBe(3.0);
  });
});
