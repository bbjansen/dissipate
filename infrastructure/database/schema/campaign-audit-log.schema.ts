import { pgTable, uuid, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const campaignAuditLog = pgTable('campaign_audit_log', {
  id:           uuid('id').defaultRandom().primaryKey(),
  campaign_id:  uuid('campaign_id').notNull(),
  action:       text('action').notNull(),
  actor_id:     uuid('actor_id'),
  actor_role:   text('actor_role'),
  details:      jsonb('details'),
  created_at:   timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  campaignIdx:  index('idx_audit_log_campaign').on(table.campaign_id, table.created_at),
  actionIdx:    index('idx_audit_log_action').on(table.action),
  actorIdx:     index('idx_audit_log_actor').on(table.actor_id),
}));
