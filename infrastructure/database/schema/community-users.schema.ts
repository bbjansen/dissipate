import { pgTable, uuid, timestamp, text, boolean, smallint, integer, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const communityUsers = pgTable('community_users', {
  id:                    uuid('id').defaultRandom().primaryKey(),

  // X identity
  x_user_id:             text('x_user_id').notNull().unique(),
  x_handle:              text('x_handle').notNull(),
  x_display_name:        text('x_display_name'),
  x_avatar_url:          text('x_avatar_url'),
  x_banner_url:          text('x_banner_url'),
  x_bio:                 text('x_bio'),
  x_location:            text('x_location'),
  x_website_url:         text('x_website_url'),
  x_verified:            boolean('x_verified'),
  x_account_type:        text('x_account_type'),
  x_pinned_tweet_id:     text('x_pinned_tweet_id'),

  // X metrics
  x_followers_count:     integer('x_followers_count'),
  x_following_count:     integer('x_following_count'),
  x_tweet_count:         integer('x_tweet_count'),
  x_listed_count:        integer('x_listed_count'),
  x_likes_count:         integer('x_likes_count'),

  // X account metadata
  x_account_created_at:  timestamp('x_account_created_at', { withTimezone: true }),
  x_profile_synced_at:   timestamp('x_profile_synced_at', { withTimezone: true }),

  // X tokens (encrypted at rest)
  x_tokens_encrypted:    text('x_tokens_encrypted').notNull(),

  // Dissipate identity
  role:                  text('role').notNull().default('community'),
  collector_key_hash:    text('collector_key_hash'),
  collector_tier:        smallint('collector_tier').notNull().default(0),
  token_balance:         integer('token_balance').notNull().default(0),
  preferences:           jsonb('preferences').notNull().default(sql`'{}'::jsonb`),

  // Tweet sync state
  tweet_sync_cursor:        text('tweet_sync_cursor'),
  tweet_backfill_cursor:    text('tweet_backfill_cursor'),
  tweet_backfill_complete:  boolean('tweet_backfill_complete').notNull().default(false),
  tweet_last_synced_at:     timestamp('tweet_last_synced_at', { withTimezone: true }),
  tweet_sync_error:         text('tweet_sync_error'),

  // Graph sync state
  graph_last_synced_at:     timestamp('graph_last_synced_at', { withTimezone: true }),
  graph_sync_error:         text('graph_sync_error'),

  // Timestamps
  created_at:            timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:            timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  xUserIdIdx:        index('idx_community_users_x_user_id').on(table.x_user_id),
  xHandleIdx:        index('idx_community_users_x_handle').on(table.x_handle),
  collectorTierIdx:  index('idx_community_users_collector_tier').on(table.collector_tier),
}));
