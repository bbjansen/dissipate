import { pgTable, uuid, timestamp, text, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const alerts = pgTable('alerts', {
  alert_id:        uuid('alert_id').defaultRandom().primaryKey(),
  type:            text('type').notNull(),
  severity:        text('severity').notNull(),
  title:           text('title').notNull(),
  body:            text('body'),
  account_id:      text('account_id'),
  campaign_id:     uuid('campaign_id'),
  created_at:      timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  acknowledged_at: timestamp('acknowledged_at', { withTimezone: true }),
  acknowledged_by: uuid('acknowledged_by'),
  dismissed_at:    timestamp('dismissed_at', { withTimezone: true }),
  dismissed_by:    uuid('dismissed_by'),
}, (table) => ({
  severityIdx: index('idx_alerts_severity').on(table.severity, table.created_at),
  typeIdx:     index('idx_alerts_type').on(table.type, table.created_at),
  createdIdx:  index('idx_alerts_created').on(table.created_at),
}));
