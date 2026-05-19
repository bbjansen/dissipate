import { pgTable, uuid, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const auditLog = pgTable('audit_log', {
  id:            uuid('id').defaultRandom().primaryKey(),
  actor_id:      text('actor_id').notNull(),
  actor_email:   text('actor_email'),
  actor_role:    text('actor_role').notNull().default('system'),
  action:        text('action').notNull(),
  resource_type: text('resource_type'),
  resource_id:   text('resource_id'),
  details:       jsonb('details').default(sql`'{}'::jsonb`),
  ip_address:    text('ip_address'),
  created_at:    timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  actorIdx:        index('idx_audit_log_actor_id').on(table.actor_id),
  actionIdx:       index('idx_audit_log_action_type').on(table.action),
  resourceTypeIdx: index('idx_audit_log_resource_type').on(table.resource_type),
  createdAtIdx:    index('idx_audit_log_created_at').on(table.created_at),
}));
