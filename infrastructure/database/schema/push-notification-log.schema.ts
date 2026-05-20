import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const pushNotificationLog = pgTable('push_notification_log', {
  id:           uuid('id').defaultRandom().primaryKey(),
  user_id:      uuid('user_id').notNull(),
  alert_type:   text('alert_type').notNull(),
  entity_id:    text('entity_id'),
  severity:     text('severity').notNull(),
  channel:      text('channel').notNull(),
  status:       text('status').notNull().default('pending'),
  delivered_at: timestamp('delivered_at', { withTimezone: true }),
  clicked_at:   timestamp('clicked_at', { withTimezone: true }),
  created_at:   timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  userIdx:    index('idx_push_log_user').on(table.user_id, table.created_at),
  statusIdx:  index('idx_push_log_status').on(table.status, table.created_at),
  alertIdx:   index('idx_push_log_alert_type').on(table.alert_type, table.created_at),
}));
