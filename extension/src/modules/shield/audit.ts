/**
 * Shield audit — filter event auditing backed by local SQLite.
 *
 * Provides:
 *  - Schema SQL for the `filter_audit` table (idempotent CREATE IF NOT EXISTS).
 *  - Batch insert of audit events.
 *  - Aggregate stats queries for the Shield Insights UI.
 *  - Unsent event retrieval for Tier 2/3 server upload.
 *  - Pruning of old events (> 30 days).
 *
 * Ported verbatim from background/shield-audit.ts with minimal changes
 * (only the import path for SqliteDriver is adjusted).
 */

import type { SqliteDriver } from '../../storage/sqlite/driver';

const LOG_PREFIX = '[Shield Audit]';

// ── Schema ─────────────────────────────────────────────────────────────────

/**
 * SQL to create the filter_audit table and indexes.
 * Called once during store initialization (idempotent via IF NOT EXISTS).
 */
export const FILTER_AUDIT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS filter_audit (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id_hash  TEXT NOT NULL,
  rule_id       TEXT NOT NULL,
  rule_type     TEXT NOT NULL,
  action        TEXT NOT NULL,
  matched_value TEXT,
  created_at    TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_filter_audit_date
  ON filter_audit(created_at);

CREATE INDEX IF NOT EXISTS idx_filter_audit_rule
  ON filter_audit(rule_id, created_at);
`;

// ── Types ──────────────────────────────────────────────────────────────────

export interface AuditEvent {
  post_id_hash: string;
  rule_id: string;
  rule_type: string;
  action: string;
  matched_value: string;
  created_at: string;
}

export interface AuditStats {
  threats_blocked_today: number;
  accounts_flagged_today: number;
  top_rule: { rule_type: string; count: number } | null;
  total_24h: number;
  breakdown_by_type: Array<{ rule_type: string; action: string; count: number }>;
}

// ── Init ───────────────────────────────────────────────────────────────────

/**
 * Initialize the filter_audit table. Call once after store is opened.
 */
export async function initFilterAuditTable(store: SqliteDriver): Promise<void> {
  try {
    await store.exec(FILTER_AUDIT_SCHEMA_SQL);
    console.log(LOG_PREFIX, 'filter_audit table initialized');
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to initialize filter_audit table:', err);
    throw err;
  }
}

// ── Write ──────────────────────────────────────────────────────────────────

/**
 * Batch insert audit events into the local filter_audit table.
 */
export async function insertAuditEvents(store: SqliteDriver, events: AuditEvent[]): Promise<void> {
  await store.run('BEGIN');
  try {
    for (const event of events) {
      await store.run(
        `INSERT INTO filter_audit (post_id_hash, rule_id, rule_type, action, matched_value, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          event.post_id_hash,
          event.rule_id,
          event.rule_type,
          event.action,
          event.matched_value,
          event.created_at,
        ]
      );
    }
    await store.run('COMMIT');
  } catch (err) {
    await store.run('ROLLBACK');
    throw err;
  }
}

// ── Read ───────────────────────────────────────────────────────────────────

/**
 * Query audit statistics for Shield Insights.
 */
export async function getAuditStats(store: SqliteDriver): Promise<AuditStats> {
  try {
    const blockedRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM filter_audit
       WHERE action = 'hide' AND date(created_at) = date('now')`
    );
    const threats_blocked_today = blockedRows[0]?.cnt ?? 0;

    const flaggedRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(DISTINCT post_id_hash) as cnt FROM filter_audit
       WHERE action = 'flag' AND date(created_at) = date('now')`
    );
    const accounts_flagged_today = flaggedRows[0]?.cnt ?? 0;

    const topRuleRows = await store.query<{ rule_type: string; cnt: number }>(
      `SELECT rule_type, COUNT(*) as cnt FROM filter_audit
       WHERE created_at > datetime('now', '-7 days')
       GROUP BY rule_type ORDER BY cnt DESC LIMIT 1`
    );
    const top_rule = topRuleRows[0]
      ? { rule_type: topRuleRows[0].rule_type, count: topRuleRows[0].cnt }
      : null;

    const totalRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM filter_audit
       WHERE created_at > datetime('now', '-1 day')`
    );
    const total_24h = totalRows[0]?.cnt ?? 0;

    const breakdownRows = await store.query<{ rule_type: string; action: string; cnt: number }>(
      `SELECT rule_type, action, COUNT(*) as cnt FROM filter_audit
       WHERE created_at > datetime('now', '-1 day')
       GROUP BY rule_type, action ORDER BY cnt DESC`
    );
    const breakdown_by_type = (
      breakdownRows as Array<{ rule_type: string; action: string; cnt: number }>
    ).map((r) => ({
      rule_type: r.rule_type,
      action: r.action,
      count: r.cnt,
    }));

    return {
      threats_blocked_today,
      accounts_flagged_today,
      top_rule,
      total_24h,
      breakdown_by_type,
    };
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to query audit stats:', err);
    return {
      threats_blocked_today: 0,
      accounts_flagged_today: 0,
      top_rule: null,
      total_24h: 0,
      breakdown_by_type: [],
    };
  }
}

/**
 * Paginated individual audit events, newest first — the local base for the
 * dashboard Audit surface (each row is one Shield filter action the user's
 * own extension took). This is the user's personal activity log; the server
 * `/audit` compliance log (staff actors, IPs) is separate tier-2+ enrichment.
 */
export async function getAuditEvents(
  store: SqliteDriver,
  limit: number,
  offset: number
): Promise<{ items: Array<AuditEvent & { id: number }>; total: number }> {
  try {
    const items = await store.query<AuditEvent & { id: number }>(
      `SELECT id, post_id_hash, rule_id, rule_type, action,
              COALESCE(matched_value, '') AS matched_value, created_at
       FROM filter_audit
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    const totalRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM filter_audit`
    );
    return { items, total: totalRows[0]?.cnt ?? 0 };
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to query audit events:', err);
    return { items: [], total: 0 };
  }
}

/**
 * Get unsynchronized audit events for server upload (Tier 2/3).
 */
export async function getUnsentAuditEvents(
  store: SqliteDriver,
  since: string,
  limit = 100
): Promise<AuditEvent[]> {
  return store.query<AuditEvent>(
    `SELECT post_id_hash, rule_id, rule_type, action, matched_value, created_at
     FROM filter_audit
     WHERE created_at > ?
     ORDER BY created_at ASC
     LIMIT ?`,
    [since, limit]
  );
}

/**
 * Prune old audit events to prevent unbounded growth (keeps last 30 days).
 */
export async function pruneOldAuditEvents(store: SqliteDriver): Promise<void> {
  try {
    await store.run(`DELETE FROM filter_audit WHERE created_at < datetime('now', '-30 days')`);
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to prune old audit events:', err);
  }
}
