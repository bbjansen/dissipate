import { pgTable, uuid, text, boolean, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const layoutProfiles = pgTable('layout_profiles', {
  id:            uuid('id').defaultRandom().primaryKey(),
  user_id:       uuid('user_id'),                          // null = system/shared
  name:          text('name').notNull(),
  page:          text('page').notNull(),                    // route: '/', '/campaigns/:id', '/network'
  layout_type:   text('layout_type').notNull().default('grid'), // 'grid' | 'dock'
  layout_data:   jsonb('layout_data').default(sql`'{}'`),   // serialized layout
  is_default:    boolean('is_default').notNull().default(false),
  is_shared:     boolean('is_shared').notNull().default(false),
  role_default:  text('role_default'),                      // 'analyst' | 'ciso' | 'guardian' | null
  created_at:    timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:    timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  userPageIdx: index('idx_layout_profiles_user_page').on(table.user_id, table.page),
  roleIdx:     index('idx_layout_profiles_role').on(table.role_default),
}));
