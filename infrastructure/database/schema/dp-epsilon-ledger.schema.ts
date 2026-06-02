// infrastructure/database/schema/dp-epsilon-ledger.schema.ts
//
// Runtime Drizzle schema for the ingestion service. Mirrors
// src/infrastructure/database/schema/dp-epsilon-ledger.schema.ts (which is the
// source of truth for migrations); this file uses the API service's naming
// conventions (snake_case keys) consistent with the other ingestion schemas in
// this directory.
import { pgTable, uuid, date, decimal, timestamp, primaryKey, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const dpEpsilonLedger = pgTable(
  'dp_epsilon_ledger',
  {
    collector_id: uuid('collector_id').notNull(),
    day:          date('day').notNull(),
    epsilon_spent: decimal('epsilon_spent', { precision: 14, scale: 6 }).notNull().default('0'),
    epsilon_cap:   decimal('epsilon_cap', { precision: 14, scale: 6 }),
    created_at:    timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updated_at:    timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => ({
    pk:  primaryKey({ columns: [table.collector_id, table.day] }),
    dayIdx: index('idx_dp_ledger_day').on(table.day),
  }),
);
