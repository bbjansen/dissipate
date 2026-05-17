// src/infrastructure/database/schema/selector-configs.schema.ts
import {
  pgTable, uuid, text, timestamp, boolean, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const selectorConfigs = pgTable(
  'selector_configs',
  {
    configId: uuid('config_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),

    platform: platformTypeEnum('platform').notNull(),
    version: text('version').notNull(),  // semantic version, e.g. '2.3.1'
    active: boolean('active').notNull().default(false),

    // Mapping of field name -> CSS selector or XPath
    selectors: text('selectors').$type<Record<string, string>>().notNull(),

    minExtensionVersion: text('min_extension_version'),
    maxExtensionVersion: text('max_extension_version'),

    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: text('published_by'),
    changeNotes: text('change_notes'),
  },
  (table) => ({
    idxActivePlatform: index('idx_selectors_active_platform')
      .on(table.platform, table.active)
      .where(sql`active = true`),
    uqPlatformVersion: { columns: [table.platform, table.version] },
  }),
);
