// src/infrastructure/database/schema/dp-epsilon-ledger.schema.ts
//
// Per-collector, per-day differential privacy epsilon budget ledger.
//
// Privacy invariant (ADR-006): every observation arrives with a `dp_epsilon`
// declaring how much privacy budget was spent producing it. Naive composition
// of independent (eps, 0)-DP mechanisms sums epsilon. Without a budget cap,
// repeated submissions from the same collector compose to unbounded privacy
// loss. This table tracks per-day cumulative epsilon and a per-collector cap
// (with global fallback `DP_EPSILON_DAILY_CAP`). Ingestion atomically increments
// the daily total and rejects (HTTP 429) when the cap would be exceeded.
import {
  pgTable, uuid, date, decimal, timestamp, primaryKey, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const dpEpsilonLedger = pgTable(
  'dp_epsilon_ledger',
  {
    collectorId: uuid('collector_id').notNull(),
    // UTC calendar day (YYYY-MM-DD). Resets at 00:00 UTC.
    day: date('day').notNull(),
    // Cumulative epsilon spent for this (collector, day).
    epsilonSpent: decimal('epsilon_spent', { precision: 14, scale: 6 })
      .notNull()
      .default('0'),
    // Effective cap applied. Captured at first insert for the day so historical
    // rows reflect the cap in force at the time. Nullable means "use global".
    epsilonCap: decimal('epsilon_cap', { precision: 14, scale: 6 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => [
    primaryKey({ columns: [table.collectorId, table.day] }),
    index('idx_dp_ledger_day').on(table.day),
  ],
);
