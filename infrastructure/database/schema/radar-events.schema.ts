import { pgTable, uuid, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const radarEvents = pgTable('radar_events', {
  id:                uuid('id').primaryKey().defaultRandom(),
  user_id:           uuid('user_id').notNull(),
  watchlist_item_id: uuid('watchlist_item_id'),
  alert_type:        text('alert_type').notNull(),
  severity:          text('severity').notNull(),
  title:             text('title').notNull(),
  body:              text('body').notNull(),
  detection_data:    jsonb('detection_data').notNull().default(sql`'{}'::jsonb`),
  channel:           text('channel'),
  delivered_at:      timestamp('delivered_at', { withTimezone: true }),
  created_at:        timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  userCreatedIdx:      index('idx_radar_events_user_created').on(table.user_id, table.created_at),
  watchlistItemIdx:    index('idx_radar_events_watchlist_item').on(table.watchlist_item_id),
}));
