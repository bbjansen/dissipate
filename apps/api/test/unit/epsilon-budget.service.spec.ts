// apps/api/test/unit/epsilon-budget.service.spec.ts
//
// Re-authored for the TypeORM-era EpsilonBudgetService (sub-project B).
// The pre-refactor spec mocked Drizzle's `db.execute()` returning a
// `{ rows: [...] }` envelope; the current implementation uses
// `dataSource.query(sql, params)` which returns the row array directly.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EpsilonBudgetService } from '../../src/app/modules/observation/budget/epsilon-budget.service';
import type { DataSource } from 'typeorm';
import type { ConfigService } from '@nestjs/config';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

interface MockDs {
  query: ReturnType<typeof vi.fn>;
}

/**
 * Build a DataSource mock whose `query()` returns a queue of row sets:
 *   1) the INSERT ... ON CONFLICT ... RETURNING (the spend attempt)
 *   2) (on denial) a SELECT for the snapshot
 * Tests that exercise both branches push two entries; otherwise one suffices.
 */
function buildDs(...rowSets: Array<unknown[]>): MockDs {
  const queue = [...rowSets];
  return {
    query: vi.fn().mockImplementation(async () => queue.shift() ?? []),
  };
}

function buildConfig(cap: number | string | undefined): ConfigService {
  return { get: vi.fn().mockReturnValue(cap) } as unknown as ConfigService;
}

describe('EpsilonBudgetService', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('records spend and returns allowed=true when the row is returned', async () => {
    const ds = buildDs([{ epsilon_spent: '1.0', epsilon_cap: '5.0' }]);
    const svc = new EpsilonBudgetService(ds as unknown as DataSource, buildConfig(5.0));

    const res = await svc.spend(ZERO_UUID, 1.0);

    expect(res.allowed).toBe(true);
    expect(res.epsilonSpentAfter).toBe(1.0);
    expect(res.epsilonCap).toBe(5.0);
    expect(res.retryAfterSeconds).toBeGreaterThan(0);
    expect(res.retryAfterSeconds).toBeLessThanOrEqual(86_400);
  });

  it('returns allowed=false and the snapshot when the INSERT returns zero rows', async () => {
    // 1st query => empty (cap exceeded), 2nd => snapshot
    const ds = buildDs(
      [],
      [{ epsilon_spent: '4.5', effective_cap: '5.0' }] // getSnapshot row
    );
    const svc = new EpsilonBudgetService(ds as unknown as DataSource, buildConfig('5.0'));

    const res = await svc.spend(ZERO_UUID, 1.0);

    expect(res.allowed).toBe(false);
    expect(res.epsilonSpentAfter).toBe(4.5);
    expect(res.epsilonCap).toBe(5.0);
  });

  it('coerces a string DP_EPSILON_DAILY_CAP into a number', async () => {
    const ds = buildDs([{ epsilon_spent: '0.5', epsilon_cap: '2.5' }]);
    const svc = new EpsilonBudgetService(ds as unknown as DataSource, buildConfig('2.5'));

    const res = await svc.spend(ZERO_UUID, 0.5);

    expect(res.allowed).toBe(true);
    expect(res.epsilonCap).toBe(2.5);
  });

  it('rejects a non-positive epsilon', async () => {
    const svc = new EpsilonBudgetService(buildDs() as unknown as DataSource, buildConfig(5));
    await expect(svc.spend(ZERO_UUID, 0)).rejects.toThrow();
    await expect(svc.spend(ZERO_UUID, -1)).rejects.toThrow();
    await expect(svc.spend(ZERO_UUID, Number.POSITIVE_INFINITY)).rejects.toThrow();
  });

  it('rejects construction with an invalid cap', () => {
    expect(
      () => new EpsilonBudgetService(buildDs() as unknown as DataSource, buildConfig(undefined))
    ).toThrow();
    expect(
      () => new EpsilonBudgetService(buildDs() as unknown as DataSource, buildConfig(-1))
    ).toThrow();
    expect(
      () => new EpsilonBudgetService(buildDs() as unknown as DataSource, buildConfig('NaN'))
    ).toThrow();
  });

  it('getSnapshot returns remaining = cap - spent', async () => {
    const ds = buildDs([{ epsilon_spent: '2.0', effective_cap: '5.0' }]);
    const svc = new EpsilonBudgetService(ds as unknown as DataSource, buildConfig(5));

    const snap = await svc.getSnapshot(ZERO_UUID);

    expect(snap.epsilonSpent).toBe(2.0);
    expect(snap.epsilonCap).toBe(5.0);
    expect(snap.epsilonRemaining).toBe(3.0);
  });
});
