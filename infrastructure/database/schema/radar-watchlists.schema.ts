import { pgTable, uuid, text, boolean, real, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const radarWatchlists = pgTable('radar_watchlists', {
  id:               uuid('id').primaryKey().defaultRandom(),
  user_id:          uuid('user_id').notNull(),
  item_type:        text('item_type').notNull(),       // 'hashtag' | 'keyword' | 'account'
  item_value:       text('item_value').notNull(),       // '#climatescam' | 'vaccine mandate' | 'hashed_author_id'
  label:            text('label'),                      // user-friendly display name
  enabled:          boolean('enabled').notNull().default(true),
  min_severity:     text('min_severity').notNull().default('medium'),
  track_sentiment:  boolean('track_sentiment').notNull().default(false),
  volume_threshold: real('volume_threshold').default(3.0),  // sigma multiplier
  created_at:       timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:       timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  userIdx:            index('idx_radar_watchlists_user').on(table.user_id),
  itemLookupIdx:      index('idx_radar_watchlists_item_lookup').on(table.item_type, table.item_value),
  userItemUniqueIdx:  uniqueIndex('idx_radar_watchlists_user_item_unique').on(table.user_id, table.item_type, table.item_value),
}));
