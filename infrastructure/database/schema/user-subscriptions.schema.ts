import { pgTable, uuid, text, timestamp, boolean, integer, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const userSubscriptions = pgTable('user_subscriptions', {
  id:               uuid('id').defaultRandom().primaryKey(),
  user_id:          uuid('user_id').notNull(),
  endpoint:         text('endpoint').notNull(),
  p256dh:           text('p256dh').notNull(),
  auth:             text('auth').notNull(),
  channel:          text('channel').notNull().default('web_push'),
  categories:       jsonb('categories').notNull().default(sql`'{}'::jsonb`),
  severity_floor:   text('severity_floor').notNull().default('medium'),
  digest_enabled:   boolean('digest_enabled').notNull().default(true),
  digest_interval:  integer('digest_interval').notNull().default(300),
  created_at:       timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:       timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
  expires_at:       timestamp('expires_at', { withTimezone: true }),
}, (table) => ({
  userIdx:     index('idx_user_subscriptions_user').on(table.user_id),
  channelIdx:  index('idx_user_subscriptions_channel').on(table.channel),
  endpointIdx: index('idx_user_subscriptions_endpoint').on(table.endpoint),
}));
