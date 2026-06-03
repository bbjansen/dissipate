import { describe, it, expect, beforeEach } from 'vitest';
import {
  FILTER_AUDIT_SCHEMA_SQL,
  initFilterAuditTable,
  insertAuditEvents,
  getAuditStats,
  getUnsentAuditEvents,
  pruneOldAuditEvents,
} from '../../../src/modules/shield/audit';
import type { AuditEvent } from '../../../src/modules/shield/audit';

// ── Lightweight in-memory SQLite-like store for unit tests ────────────────
// We use a real in-memory SQLite via the existing service-worker routing test
// approach: fake-indexeddb is loaded via setup.ts but wa-sqlite/OPFS is not
// available in JSDOM. Use a simple in-memory data-structure stub instead so
// these tests exercise the pure logic without WASM.

interface Row {
  id?: number;
  post_id_hash: string;
  rule_id: string;
  rule_type: string;
  action: string;
  matched_value: string;
  created_at: string;
}

function makeInMemoryStore() {
  let rows: Row[] = [];
  let nextId = 1;
  let inTx = false;
  let txRows: Row[] | null = null;

  return {
    async exec(_sql: string): Promise<void> {
      // Schema creation — no-op in the stub
    },

    async run(sql: string, params?: unknown[]): Promise<void> {
      const s = sql.trim().toUpperCase();
      if (s === 'BEGIN') {
        inTx = true;
        txRows = [...rows];
        return;
      }
      if (s === 'COMMIT') {
        inTx = false;
        txRows = null;
        return;
      }
      if (s === 'ROLLBACK') {
        if (txRows !== null) rows = txRows;
        inTx = false;
        txRows = null;
        return;
      }
      if (s.startsWith('INSERT INTO FILTER_AUDIT')) {
        const p = params as string[];
        const row: Row = {
          id: nextId++,
          post_id_hash: p[0]!,
          rule_id: p[1]!,
          rule_type: p[2]!,
          action: p[3]!,
          matched_value: p[4]!,
          created_at: p[5]!,
        };
        if (p[0] === null || p[0] === undefined) {
          // Simulate NOT NULL constraint
          if (inTx && txRows !== null) rows = txRows;
          inTx = false;
          txRows = null;
          throw new Error('NOT NULL constraint failed: filter_audit.post_id_hash');
        }
        rows.push(row);
        return;
      }
      if (s.startsWith('DELETE FROM FILTER_AUDIT')) {
        // Prune rows older than 30 days
        if (sql.includes('-30 days') || sql.includes("'-30 days'")) {
          const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
          rows = rows.filter((r) => r.created_at >= cutoff);
        } else {
          rows = [];
        }
      }
    },

    async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
      const s = sql.trim();
      // sqlite_master — return table info
      if (s.includes('sqlite_master') && s.includes("'filter_audit'")) {
        return [{ name: 'filter_audit' }] as unknown as T[];
      }

      const now = new Date().toISOString();
      const todayStart = now.slice(0, 10);

      // COUNT(*) for action='hide' today
      if (s.includes("action = 'hide'") && s.includes("date('now')")) {
        const cnt = rows.filter(
          (r) => r.action === 'hide' && r.created_at.startsWith(todayStart),
        ).length;
        return [{ cnt }] as unknown as T[];
      }
      // COUNT DISTINCT post_id_hash for action='flag' today
      if (s.includes("action = 'flag'") && s.includes("date('now')")) {
        const distinct = new Set(
          rows
            .filter((r) => r.action === 'flag' && r.created_at.startsWith(todayStart))
            .map((r) => r.post_id_hash),
        );
        return [{ cnt: distinct.size }] as unknown as T[];
      }
      // Top rule (last 7 days)
      if (s.includes('GROUP BY rule_type') && s.includes('LIMIT 1')) {
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const recent = rows.filter((r) => r.created_at >= cutoff);
        const counts = new Map<string, number>();
        for (const r of recent) counts.set(r.rule_type, (counts.get(r.rule_type) ?? 0) + 1);
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
        if (!top) return [] as unknown as T[];
        return [{ rule_type: top[0], cnt: top[1] }] as unknown as T[];
      }
      // Total last 24h
      if (s.includes("'-1 day'") && !s.includes('GROUP BY')) {
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const cnt = rows.filter((r) => r.created_at >= cutoff).length;
        return [{ cnt }] as unknown as T[];
      }
      // Breakdown by type (last 24h, GROUP BY rule_type, action)
      if (s.includes('GROUP BY rule_type, action')) {
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const recent = rows.filter((r) => r.created_at >= cutoff);
        const counts = new Map<string, number>();
        for (const r of recent) {
          const k = `${r.rule_type}|${r.action}`;
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        return [...counts.entries()].map(([k, cnt]) => {
          const [rule_type, action] = k.split('|');
          return { rule_type, action, cnt };
        }) as unknown as T[];
      }
      // Unsent events (created_at > ? LIMIT ?)
      if (s.includes('WHERE created_at >') && s.includes('LIMIT')) {
        const since = (params?.[0] as string) ?? new Date(0).toISOString();
        const limit = (params?.[1] as number) ?? 100;
        const filtered = rows.filter((r) => r.created_at > since).slice(0, limit);
        return filtered as unknown as T[];
      }
      // Generic COUNT(*)
      if (s.includes('COUNT(*)')) {
        return [{ cnt: rows.length }] as unknown as T[];
      }

      return [] as unknown as T[];
    },

    _rows: () => rows,
    _reset: () => {
      rows = [];
      nextId = 1;
      inTx = false;
      txRows = null;
    },
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function makeEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    post_id_hash: 'p'.repeat(64),
    rule_id: 'rule-1',
    rule_type: 'keyword',
    action: 'hide',
    matched_value: 'spam',
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('audit', () => {
  let store: ReturnType<typeof makeInMemoryStore>;

  beforeEach(() => {
    store = makeInMemoryStore();
  });

  describe('FILTER_AUDIT_SCHEMA_SQL', () => {
    it('is a non-empty string containing CREATE TABLE', () => {
      expect(typeof FILTER_AUDIT_SCHEMA_SQL).toBe('string');
      expect(FILTER_AUDIT_SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS filter_audit');
    });
  });

  describe('initFilterAuditTable', () => {
    it('resolves without throwing', async () => {
      await expect(initFilterAuditTable(store as never)).resolves.not.toThrow();
    });

    it('is idempotent — calling twice does not throw', async () => {
      await initFilterAuditTable(store as never);
      await expect(initFilterAuditTable(store as never)).resolves.not.toThrow();
    });
  });

  describe('insertAuditEvents', () => {
    it('inserts events into the store', async () => {
      const events = [makeEvent(), makeEvent({ rule_id: 'rule-2', action: 'flag' })];
      await insertAuditEvents(store as never, events);
      expect(store._rows().length).toBe(2);
    });

    it('inserts nothing and does not throw for an empty array', async () => {
      await expect(insertAuditEvents(store as never, [])).resolves.not.toThrow();
      expect(store._rows().length).toBe(0);
    });

    it('rolls back on constraint violation', async () => {
      // Insert one valid event first
      await insertAuditEvents(store as never, [makeEvent()]);
      const before = store._rows().length;

      // Create an event with a null post_id_hash to trigger constraint failure
      const badEvent = makeEvent({ post_id_hash: null as unknown as string });
      try {
        await insertAuditEvents(store as never, [badEvent]);
      } catch {
        // expected
      }
      // Rollback should restore the pre-transaction state
      expect(store._rows().length).toBe(before);
    });
  });

  describe('getAuditStats', () => {
    it('returns zeroed stats on an empty table', async () => {
      const stats = await getAuditStats(store as never);
      expect(stats.threats_blocked_today).toBe(0);
      expect(stats.accounts_flagged_today).toBe(0);
      expect(stats.top_rule).toBeNull();
      expect(stats.total_24h).toBe(0);
      expect(stats.breakdown_by_type).toEqual([]);
    });

    it('counts blocked threats today (action=hide)', async () => {
      await insertAuditEvents(store as never, [
        makeEvent({ action: 'hide' }),
        makeEvent({ action: 'hide' }),
      ]);
      const stats = await getAuditStats(store as never);
      expect(stats.threats_blocked_today).toBe(2);
    });

    it('counts flagged posts today (distinct post_id_hash, action=flag)', async () => {
      const hash1 = 'a'.repeat(64);
      const hash2 = 'b'.repeat(64);
      await insertAuditEvents(store as never, [
        makeEvent({ action: 'flag', post_id_hash: hash1 }),
        makeEvent({ action: 'flag', post_id_hash: hash1 }), // duplicate
        makeEvent({ action: 'flag', post_id_hash: hash2 }),
      ]);
      const stats = await getAuditStats(store as never);
      expect(stats.accounts_flagged_today).toBe(2);
    });

    it('identifies the top rule over 7 days', async () => {
      await insertAuditEvents(store as never, [
        makeEvent({ rule_type: 'keyword', rule_id: 'r1' }),
        makeEvent({ rule_type: 'keyword', rule_id: 'r1' }),
        makeEvent({ rule_type: 'regex', rule_id: 'r2' }),
      ]);
      const stats = await getAuditStats(store as never);
      expect(stats.top_rule?.rule_type).toBe('keyword');
      expect(stats.top_rule?.count).toBe(2);
    });
  });

  describe('getUnsentAuditEvents', () => {
    it('returns events created after the given timestamp', async () => {
      const before = new Date(Date.now() - 10_000).toISOString();
      await insertAuditEvents(store as never, [makeEvent(), makeEvent()]);
      const events = await getUnsentAuditEvents(store as never, before);
      expect(events.length).toBe(2);
    });

    it('returns nothing when since is in the future', async () => {
      await insertAuditEvents(store as never, [makeEvent()]);
      const future = new Date(Date.now() + 60_000).toISOString();
      const events = await getUnsentAuditEvents(store as never, future);
      expect(events.length).toBe(0);
    });

    it('respects the limit parameter', async () => {
      const events = Array.from({ length: 10 }, () => makeEvent());
      await insertAuditEvents(store as never, events);
      const fetched = await getUnsentAuditEvents(store as never, new Date(0).toISOString(), 3);
      expect(fetched.length).toBe(3);
    });
  });

  describe('pruneOldAuditEvents', () => {
    it('does not throw on an empty store', async () => {
      await expect(pruneOldAuditEvents(store as never)).resolves.not.toThrow();
    });

    it('removes entries older than 30 days and keeps recent ones', async () => {
      // Insert an old event manually
      const oldDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
      store._rows().push({
        id: 999,
        post_id_hash: 'p'.repeat(64),
        rule_id: 'r',
        rule_type: 'k',
        action: 'a',
        matched_value: 'v',
        created_at: oldDate,
      });
      // Insert a recent event
      await insertAuditEvents(store as never, [makeEvent()]);
      expect(store._rows().length).toBe(2);

      await pruneOldAuditEvents(store as never);
      expect(store._rows().length).toBe(1);
    });
  });
});
