import {
  pgTable, uuid, timestamp, text, integer, jsonb, uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const selectorConfigs = pgTable('selector_configs', {
  config_id:        uuid('config_id').defaultRandom().primaryKey(),
  platform:         text('platform').notNull(),
  version:          integer('version').notNull().default(1),
  selectors:        jsonb('selectors').notNull(),
  published_at:     timestamp('published_at', { withTimezone: true }).notNull().default(sql`now()`),
  created_at:       timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  platformVersionUq: uniqueIndex('uq_selector_configs_platform_version').on(table.platform, table.version),
}));
