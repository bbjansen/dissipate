import type { SqliteDriver as LocalSQLiteStore } from '../storage/sqlite/driver';

const LOG_PREFIX = '[Shield Audit]';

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

/**
 * Initialize the filter_audit table. Call once after store is opened.
 */
export async function initFilterAuditTable(store: LocalSQLiteStore): Promise<void> {
  try {
    await store.exec(FILTER_AUDIT_SCHEMA_SQL);
    console.log(LOG_PREFIX, 'filter_audit table initialized');
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to initialize filter_audit table:', err);
    throw err;
  }
}

/**
 * Batch insert audit events into the local filter_audit table.
 */
export async function insertAuditEvents(
  store: LocalSQLiteStore,
  events: AuditEvent[],
): Promise<void> {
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
        ],
      );
    }
    await store.run('COMMIT');
  } catch (err) {
    await store.run('ROLLBACK');
    throw err;
  }
}

/**
 * Query audit statistics for Shield Insights.
 */
export async function getAuditStats(store: LocalSQLiteStore): Promise<AuditStats> {
  try {
    // Threats blocked today
    const blockedRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM filter_audit
       WHERE action = 'hide' AND date(created_at) = date('now')`,
    );
    const threats_blocked_today = blockedRows[0]?.cnt ?? 0;

    // Accounts flagged today (distinct post_id_hash with action='flag')
    const flaggedRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(DISTINCT post_id_hash) as cnt FROM filter_audit
       WHERE action = 'flag' AND date(created_at) = date('now')`,
    );
    const accounts_flagged_today = flaggedRows[0]?.cnt ?? 0;

    // Top rule (last 7 days)
    const topRuleRows = await store.query<{ rule_type: string; cnt: number }>(
      `SELECT rule_type, COUNT(*) as cnt FROM filter_audit
       WHERE created_at > datetime('now', '-7 days')
       GROUP BY rule_type ORDER BY cnt DESC LIMIT 1`,
    );
    const top_rule = topRuleRows[0]
      ? { rule_type: topRuleRows[0].rule_type, count: topRuleRows[0].cnt }
      : null;

    // Total in last 24h
    const totalRows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM filter_audit
       WHERE created_at > datetime('now', '-1 day')`,
    );
    const total_24h = totalRows[0]?.cnt ?? 0;

    // Breakdown by type (last 24h)
    const breakdownRows = await store.query<{ rule_type: string; action: string; cnt: number }>(
      `SELECT rule_type, action, COUNT(*) as cnt FROM filter_audit
       WHERE created_at > datetime('now', '-1 day')
       GROUP BY rule_type, action ORDER BY cnt DESC`,
    );
    const breakdown_by_type = breakdownRows.map((r) => ({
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
 * Get unsynchronized audit events for server upload (Tier 2/3).
 * Returns events created since the given timestamp, up to `limit`.
 * The caller should track the last synced timestamp externally.
 */
export async function getUnsentAuditEvents(
  store: LocalSQLiteStore,
  since: string,
  limit = 100,
): Promise<AuditEvent[]> {
  const rows = await store.query<AuditEvent>(
    `SELECT post_id_hash, rule_id, rule_type, action, matched_value, created_at
     FROM filter_audit
     WHERE created_at > ?
     ORDER BY created_at ASC
     LIMIT ?`,
    [since, limit],
  );
  return rows;
}

/**
 * Prune old audit events to prevent unbounded growth.
 * Keeps the last 30 days of data.
 */
export async function pruneOldAuditEvents(store: LocalSQLiteStore): Promise<void> {
  try {
    await store.run(
      `DELETE FROM filter_audit WHERE created_at < datetime('now', '-30 days')`,
    );
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to prune old audit events:', err);
  }
}
