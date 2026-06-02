import {
  pgTable, uuid, text, timestamp, smallint, integer, real,
  boolean, index, uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  platformTypeEnum, observationTypeEnum, sentimentLabelEnum, stegoTriageEnum,
} from './enums.schema';

export const observations = pgTable('observations', {
  observation_id:     uuid('observation_id').defaultRandom().primaryKey(),
  observed_at:        timestamp('observed_at', { withTimezone: true }).notNull(),
  created_at:         timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:         timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
  platform:           platformTypeEnum('platform').notNull(),
  platform_post_id:   text('platform_post_id').notNull(),
  platform_author_id: text('platform_author_id').notNull(),
  first_seen_at:      timestamp('first_seen_at', { withTimezone: true }).notNull(),
  last_seen_at:       timestamp('last_seen_at', { withTimezone: true }).notNull(),
  obs_type:           observationTypeEnum('obs_type').notNull(),
  language:           text('language'),
  text_excerpt:       text('text_excerpt'),
  text_hash:          text('text_hash'),
  text_length:        integer('text_length'),
  cc_who:             text('cc_who'),
  cc_whom:            text('cc_whom'),
  cc_citing:          text('cc_citing'),
  cc_sentiment:       sentimentLabelEnum('cc_sentiment').default('unknown'),
  cascade_depth:      smallint('cascade_depth').default(0),
  cascade_root_id:    uuid('cascade_root_id'),
  reply_to_id:        text('reply_to_id'),
  repost_of_id:       text('repost_of_id'),
  likes:              integer('likes'),
  reposts:            integer('reposts'),
  replies:            integer('replies'),
  quotes:             integer('quotes'),
  views:              integer('views'),
  bookmarks:          integer('bookmarks'),
  media_count:        smallint('media_count').default(0),
  has_url:            boolean('has_url').default(false),
  has_media:          boolean('has_media').default(false),
  hashtags:           text('hashtags').array(),
  urls:               text('urls').array(),
  stego_flag:         stegoTriageEnum('stego_flag').default('not_checked'),
  stego_score:        real('stego_score'),
  stego_checked_at:   timestamp('stego_checked_at', { withTimezone: true }),
  collector_count:    smallint('collector_count').default(1),
  first_collector_id: uuid('first_collector_id').notNull(),
  dp_epsilon:         real('dp_epsilon').notNull(),
  source_app:         text('source_app'),
  conversation_id:    text('conversation_id'),
  possibly_sensitive: boolean('possibly_sensitive'),
  media_keys:         text('media_keys').array(),
  deleted_at:         timestamp('deleted_at', { withTimezone: true }),
  deletion_reason:    text('deletion_reason'),
  platform_data:      text('platform_data'),
}, (table) => ({
  // observations is a TimescaleDB hypertable partitioned by observed_at.
  // The unique index must include the partition key, so all three columns
  // (platform, platform_post_id, observed_at) are required. This matches the
  // canonical migration `uq_observations_platform_post` from 0000.
  platformPostUniq:   uniqueIndex('uq_observations_platform_post').on(table.platform, table.platform_post_id, table.observed_at),
  platformAuthorIdx:  index('idx_obs_platform_author').on(table.platform, table.platform_author_id, table.observed_at),
  typeTimeIdx:        index('idx_obs_type_time').on(table.obs_type, table.observed_at),
  authorTimeIdx:      index('idx_obs_author_time').on(table.platform_author_id, table.observed_at),
  textHashIdx:        index('idx_obs_text_hash').using('hash', table.text_hash),
  hashtagsIdx:        index('idx_obs_hashtags').using('gin', table.hashtags),
}));
