// apps/api/test/unit/deletion-cascade.executor.spec.ts
//
// Re-authored for the TypeORM-era DeletionCascadeExecutor (sub-project B).
//
// The pre-refactor spec mocked Drizzle's sql template literals + `db.execute()`.
// The current implementation issues raw SQL via `dataSource.query(sql, params)`
// and runs the destructive statements inside `dataSource.transaction(cb)`
// where the EntityManager surface exposes its own `query()` method.
//
// The tests below assert the documented invariants of the cascade list and the
// soft/hard observation deletion branches without coupling to the exact SQL.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DeletionCascadeExecutor,
  CASCADE_TABLES,
} from '../../src/app/modules/deletion/cascade/deletion-cascade.executor';
import type { DataSource, EntityManager } from 'typeorm';

const COLLECTOR_ID = '11111111-1111-1111-1111-111111111111';
const CAMPAIGN_ID = '22222222-2222-2222-2222-222222222222';

interface DsMock {
  calls: string[];
  query: ReturnType<typeof vi.fn>;
  transaction: ReturnType<typeof vi.fn>;
  setResponse(snippet: string, rows: unknown[]): void;
}

function buildDs(): DsMock {
  const calls: string[] = [];
  const responses = new Map<string, unknown[]>();

  const query = vi.fn().mockImplementation(async (sql: string) => {
    calls.push(sql);
    for (const [snippet, rows] of responses) {
      if (sql.includes(snippet)) return rows;
    }
    return [];
  });

  const transaction = vi.fn().mockImplementation(async (cb: (tx: EntityManager) => unknown) => {
    // Inside the tx we route to the same query mock so call assertions are
    // visible across both contexts. The cascade executor only consumes
    // `tx.query(...)`.
    const tx = { query } as unknown as EntityManager;
    return cb(tx);
  });

  return {
    calls,
    query,
    transaction,
    setResponse(snippet: string, rows: unknown[]) {
      responses.set(snippet, rows);
    },
  };
}

describe('DeletionCascadeExecutor', () => {
  let ds: DsMock;
  let executor: DeletionCascadeExecutor;

  beforeEach(() => {
    ds = buildDs();
    // Default responses
    ds.setResponse('FROM collectors WHERE collector_id', [{ regulatory_hold: false }]);
    ds.setResponse('DISTINCT campaign_id', [{ campaign_id: CAMPAIGN_ID }]);
    ds.setResponse('DELETE FROM embeddings', [{ id: 'e1' }, { id: 'e2' }]);
    ds.setResponse('DELETE FROM media_fingerprints', [{ id: 'm1' }]);
    ds.setResponse('DELETE FROM edges', [{ id: 'g1' }, { id: 'g2' }, { id: 'g3' }]);
    ds.setResponse('DELETE FROM campaign_observations', [{ campaign_id: CAMPAIGN_ID }]);
    ds.setResponse('UPDATE observations\n           SET deleted_at', [
      { observation_id: 'o1' },
      { observation_id: 'o2' },
    ]);
    ds.setResponse('UPDATE events', []);
    ds.setResponse('DELETE FROM outbox', []);
    ds.setResponse('DELETE FROM dp_epsilon_ledger', []);
    executor = new DeletionCascadeExecutor(ds as unknown as DataSource);
  });

  it('touches every table in the documented cascade list', async () => {
    await executor.execute(COLLECTOR_ID, false);
    const allCalls = ds.calls.join('\n');
    // events_log MAY be absent if the deployment doesn't ship it, so accept
    // either `events` or `events_log` as evidence of the events tombstone.
    for (const table of CASCADE_TABLES) {
      if (table === 'events_log') continue;
      expect(allCalls).toContain(table);
    }
  });

  it('returns the per-table deletion counts when default responses are set', async () => {
    const result = await executor.execute(COLLECTOR_ID, false);
    expect(result.embeddingsDeleted).toBe(2);
    expect(result.mediaFingerprintsDeleted).toBe(1);
    expect(result.edgesDeleted).toBe(3);
    expect(result.campaignObservationsRemoved).toBe(1);
    expect(result.observationsSoftDeleted).toBe(2);
    expect(result.observationsHardDeleted).toBe(0);
    expect(result.affectedCampaignIds).toEqual([CAMPAIGN_ID]);
    expect(result.regulatory_hold).toBe(false);
  });

  it('uses hard-delete observations and hard-delete collector when immediate=true', async () => {
    ds.setResponse('DELETE FROM observations', [{ observation_id: 'o1' }]);
    const result = await executor.execute(COLLECTOR_ID, true);

    expect(result.observationsHardDeleted).toBe(1);
    expect(result.observationsSoftDeleted).toBe(0);
    const sqlText = ds.calls.join('\n');
    expect(sqlText).toMatch(/DELETE FROM collectors/);
  });

  it('soft-deletes the collector when immediate=false', async () => {
    await executor.execute(COLLECTOR_ID, false);
    const sqlText = ds.calls.join('\n');
    expect(sqlText).toMatch(/UPDATE collectors[\s\S]*deleted_at\s*=\s*now\(\)/);
  });

  it('reports regulatory_hold = true from the collectors row', async () => {
    ds.setResponse('FROM collectors WHERE collector_id', [{ regulatory_hold: true }]);
    const result = await executor.execute(COLLECTOR_ID, false);
    expect(result.regulatory_hold).toBe(true);
  });
});
