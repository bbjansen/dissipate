import { pgTable, uuid, timestamp, text, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const dashboardUsers = pgTable('dashboard_users', {
  id:              uuid('id').defaultRandom().primaryKey(),
  email:           text('email').notNull().unique(),
  password_hash:   text('password_hash').notNull(),
  role:            text('role').notNull().default('analyst'),
  display_name:    text('display_name'),
  trust_score_band: text('trust_score_band').default('C'),
  created_at:      timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:      timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  emailIdx:  index('idx_dashboard_users_email').on(table.email),
  roleIdx:   index('idx_dashboard_users_role').on(table.role),
}));
