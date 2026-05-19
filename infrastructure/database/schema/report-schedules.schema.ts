import { pgTable, uuid, text, timestamp, boolean, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const reportSchedules = pgTable('report_schedules', {
  id:              uuid('id').defaultRandom().primaryKey(),
  name:            text('name').notNull(),
  template:        text('template').notNull(),
  schedule:        text('schedule').notNull(),
  enabled:         boolean('enabled').default(true),
  last_run_at:     timestamp('last_run_at', { withTimezone: true }),
  next_run_at:     timestamp('next_run_at', { withTimezone: true }),
  created_by:      uuid('created_by'),
  filters:         jsonb('filters').default(sql`'{}'`),
  created_at:      timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:      timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  templateIdx: index('idx_report_schedules_template').on(table.template),
  enabledIdx:  index('idx_report_schedules_enabled').on(table.enabled, table.next_run_at),
}));

export const generatedReports = pgTable('generated_reports', {
  id:              uuid('id').defaultRandom().primaryKey(),
  schedule_id:     uuid('schedule_id'),
  template:        text('template').notNull(),
  title:           text('title').notNull(),
  html_content:    text('html_content').notNull(),
  metadata:        jsonb('metadata').default(sql`'{}'`),
  generated_by:    text('generated_by'),
  created_at:      timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  scheduleIdx:  index('idx_generated_reports_schedule').on(table.schedule_id),
  templateIdx:  index('idx_generated_reports_template').on(table.template),
  createdIdx:   index('idx_generated_reports_created').on(table.created_at),
}));
