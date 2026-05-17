import { pgTable, uuid, timestamp, text, boolean, integer } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const deletionAudits = pgTable('deletion_audits', {
  deletion_audit_id:          uuid('deletion_audit_id').defaultRandom().primaryKey(),
  requested_at:               timestamp('requested_at', { withTimezone: true }).notNull().default(sql`now()`),
  completed_at:               timestamp('completed_at', { withTimezone: true }),
  collector_id:               uuid('collector_id').notNull(),
  reason:                     text('reason'),
  immediate:                  boolean('immediate').notNull().default(false),
  regulatory_hold:            boolean('regulatory_hold').notNull().default(false),
  observations_soft_deleted:  integer('observations_soft_deleted').notNull().default(0),
  observations_hard_deleted:  integer('observations_hard_deleted').notNull().default(0),
  events_tombstoned:          integer('events_tombstoned').notNull().default(0),
  affected_campaigns:         text('affected_campaigns').array().default(sql`'{}'`),
  status:                     text('status').notNull().default('pending'),
  operator_notes:             text('operator_notes'),
});
