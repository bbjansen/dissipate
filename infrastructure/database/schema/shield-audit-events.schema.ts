import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const shieldAuditEvents = pgTable('shield_audit_events', {
  id:             uuid('id').defaultRandom().primaryKey(),
  user_id:        uuid('user_id').notNull(),
  post_id_hash:   text('post_id_hash').notNull(),
  rule_id:        text('rule_id').notNull(),
  rule_type:      text('rule_type').notNull(),
  action:         text('action').notNull(),
  matched_value:  text('matched_value'),
  created_at:     timestamp('created_at', { withTimezone: true }).notNull(),
  received_at:    timestamp('received_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  userCreatedIdx:   index('idx_shield_audit_user_created').on(table.user_id, table.created_at),
  ruleTypeIdx:      index('idx_shield_audit_rule_type').on(table.rule_type, table.created_at),
  createdAtIdx:     index('idx_shield_audit_created_at').on(table.created_at),
}));
