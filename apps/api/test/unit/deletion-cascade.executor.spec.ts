// apps/api/test/unit/deletion-cascade.executor.spec.ts
//
// Unit tests for the GDPR Art. 17 cascade executor (Finding #28). The tests
// drive the executor against an in-memory mock of `db.execute()` and assert
// that every table in the documented cascade list is touched.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DeletionCascadeExecutor,
  CASCADE_TABLES,
} from '../../src/app/modules/deletion/cascade/deletion-cascade.executor';

const COLLECTOR_ID = '11111111-1111-1111-1111-111111111111';
const CAMPAIGN_ID = '22222222-2222-2222-2222-222222222222';

/**
 * Build a db mock that records every SQL statement issued and returns
 * configurable responses keyed by a substring of the rendered SQL.
 */
function buildDb() {
  const calls: string[] = [];
  // Drizzle's sql template literal renders to a query object; the mock's
  // execute() inspects the queryChunks if present, else falls back to
  // stringifying the argument.
  function renderSql(arg: unknown): string {
    const a = arg as { queryChunks?: Array<{ value?: unknown[] } | string> };
    if (a?.queryChunks) {
      return a.queryChunks
        .map((c: any) => {
          if (typeof c === 'string') return c;
          if (Array.isArray(c?.value)) return c.value.join('');
          return '';
        })
        .join('');
    }
    return String(arg);
  }

  const responses = new Map<string, { rows: any[]; rowCount?: number }>();

  const execute = vi.fn().mockImplementation(async (arg: unknown) => {
    const rendered = renderSql(arg);
    calls.push(rendered);
    for (const [snippet, resp] of responses) {
      if (rendered.includes(snippet)) return resp;
    }
    return { rows: [], rowCount: 0 };
  });

  return {
    calls,
    setResponse(snippet: string, rows: any[], rowCount?: number) {
      const entry: { rows: any[]; rowCount?: number } = { rows };
      if (rowCount !== undefined) entry.rowCount = rowCount;
      responses.set(snippet, entry);
    },
    execute,
    transaction: vi.fn().mockImplementation(async (cb: (tx: any) => Promise<unknown>) => {
      // Within the transaction, route execute() calls to the same mock so we
      // can observe them in `calls`.
      const tx = { execute };
      return cb(tx);
    }),
  };
}

describe('DeletionCascadeExecutor', () => {
  let executor: DeletionCascadeExecutor;
  let db: ReturnType<typeof buildDb>;

  beforeEach(() => {
    db = buildDb();
    db.setResponse('FROM collectors', [{ regulatory_hold: false }]);
    db.setResponse('FROM campaign_observations', [{ campaign_id: CAMPAIGN_ID }]);
    db.setResponse('DELETE FROM embeddings', [{ id: 'e1' }, { id: 'e2' }]);
    db.setResponse('DELETE FROM media_fingerprints', [{ id: 'm1' }]);
    db.setResponse('DELETE FROM edges', [{ id: 'g1' }, { id: 'g2' }, { id: 'g3' }]);
    db.setResponse('DELETE FROM campaign_observations', [{ campaign_id: CAMPAIGN_ID }]);
    db.setResponse('UPDATE observations', [{ observation_id: 'o1' }, { observation_id: 'o2' }]);
    db.setResponse('UPDATE events', []);
    db.setResponse('DELETE FROM outbox', []);
    db.setResponse('DELETE FROM dp_epsilon_ledger', []);
    executor = new DeletionCascadeExecutor(db as any);
  });

  it('touches every table in the documented cascade list', async () => {
    await executor.execute(COLLECTOR_ID, false);
    const allCalls = db.calls.join('\n');
    for (const table of CASCADE_TABLES) {
      // Each table name MUST appear somewhere in the executed SQL.
      expect(allCalls).toContain(table);
    }
  });

  it('returns the per-table deletion counts', async () => {
    const result = await executor.execute(COLLECTOR_ID, false);
    expect(result.embeddingsDeleted).toBe(2);
    expect(result.mediaFingerprintsDeleted).toBe(1);
    expect(result.edgesDeleted).toBe(3);
    expect(result.campaignObservationsRemoved).toBe(1);
    expect(result.observationsSoftDeleted).toBe(2);
    expect(result.affectedCampaignIds).toEqual([CAMPAIGN_ID]);
    expect(result.regulatory_hold).toBe(false);
  });

  it('uses hard-delete observations when immediate=true', async () => {
    db.setResponse('DELETE FROM observations', [{ observation_id: 'o1' }]);
    const result = await executor.execute(COLLECTOR_ID, true);
    expect(result.observationsHardDeleted).toBe(1);
    expect(result.observationsSoftDeleted).toBe(0);
    const sqlText = db.calls.join('\n');
    expect(sqlText).toMatch(/DELETE FROM\s+collectors/);
  });

  it('soft-deletes the collector when immediate=false', async () => {
    await executor.execute(COLLECTOR_ID, false);
    const sqlText = db.calls.join('\n');
    expect(sqlText).toMatch(/UPDATE\s+collectors[\s\S]*deleted_at\s*=\s*now\(\)/);
  });

  it('reports regulatory_hold from the collectors row', async () => {
    db.setResponse('FROM collectors', [{ regulatory_hold: true }]);
    const result = await executor.execute(COLLECTOR_ID, false);
    expect(result.regulatory_hold).toBe(true);
  });
});
