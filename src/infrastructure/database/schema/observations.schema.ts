// src/infrastructure/database/schema/observations.schema.ts
import {
  pgTable, uuid, text, timestamp, smallint, integer, real,
  boolean, index, uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  platformTypeEnum, observationTypeEnum, sentimentLabelEnum, stegoTriageEnum,
} from './enums.schema';
import { vector } from './_vector';

export const observations = pgTable(
  'observations',
  {
    // --- Identity ---
    // Composite PK: (observation_id, observed_at). TimescaleDB requires the partition key
    // (observed_at) to be part of the primary key.
    observationId: uuid('observation_id').defaultRandom().notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),

    // --- Platform identification (pseudonymized) ---
    platform: platformTypeEnum('platform').notNull(),
    // HMAC-SHA256 of platform-native post ID. 64-char hex string — NOT a UUID.
    platformPostId: text('platform_post_id').notNull(),
    // HMAC-SHA256 of platform-native author ID. 64-char hex string — NOT a UUID.
    platformAuthorId: text('platform_author_id').notNull(),

    // --- Temporal provenance ---
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),

    // --- Content classification ---
    obsType: observationTypeEnum('obs_type').notNull(),
    language: text('language'),  // BCP-47 tag

    // --- Text content (DP-noised or null; raw text is NEVER stored) ---
    // First 280 chars with Gaussian DP noise applied at collection time.
    textExcerpt: text('text_excerpt'),
    // SHA-256 of original text for exact co-tweet detection. Not reversible.
    textHash: text('text_hash'),
    textLength: integer('text_length'),

    // --- Cognitive compression tuple ---
    ccWho: text('cc_who'),
    ccWhom: text('cc_whom'),
    ccCiting: text('cc_citing'),
    ccSentiment: sentimentLabelEnum('cc_sentiment').default('unknown'),

    // --- Cascade position ---
    cascadeDepth: smallint('cascade_depth').default(0),
    cascadeRootId: uuid('cascade_root_id'),
    // HMAC-SHA256 of platform post ID (64-char hex), nullable
    replyToId: text('reply_to_id'),
    // HMAC-SHA256 of platform post ID (64-char hex), nullable
    repostOfId: text('repost_of_id'),

    // --- Engagement metrics (snapshot at collection time) ---
    likes: integer('likes'),
    reposts: integer('reposts'),
    replies: integer('replies'),
    quotes: integer('quotes'),
    views: integer('views'),
    bookmarks: integer('bookmarks'),

    // --- Media signals ---
    mediaCount: smallint('media_count').default(0),
    hasUrl: boolean('has_url').default(false),
    hasMedia: boolean('has_media').default(false),
    hashtags: text('hashtags').array(),
    urls: text('urls').array(),  // HMAC-pseudonymized where applicable

    // --- Steganography triage ---
    stegoFlag: stegoTriageEnum('stego_flag').default('not_checked'),
    stegoScore: real('stego_score'),
    stegoCheckedAt: timestamp('stego_checked_at', { withTimezone: true }),

    // --- Collection provenance ---
    collectorCount: smallint('collector_count').default(1),
    firstCollectorId: uuid('first_collector_id').notNull(),

    // --- Privacy budget (ARCHITECTURE INVARIANT: dp_epsilon IS NOT NULL) ---
    // Records the DP epsilon applied to text features before storage.
    // A NULL here is a privacy invariant violation — blocked at DB constraint level.
    dpEpsilon: real('dp_epsilon').notNull(),

    // --- pgvector: 384-dim DP-noised text embedding ---
    // Stored here for chunk-local similarity; NOT HNSW-indexed on the hypertable
    // (HNSW is incompatible with TimescaleDB columnstore). Full HNSW search uses
    // the separate embeddings table.
    embedding: vector('embedding', 384),

    // --- GDPR ---
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    // Platform-specific escape hatch (e.g. Reddit subreddit, TikTok duet_info)
    platformData: text('platform_data').$type<Record<string, unknown>>(),
  },
  (table) => ({
    // TimescaleDB requires the partition key (observed_at) in the PK.
    pk: { columns: [table.observationId, table.observedAt] },

    // Unique: one canonical record per platform post
    uqPlatformPost: uniqueIndex('uq_observations_platform_post')
      .on(table.platform, table.platformPostId),

    // B-tree indexes
    idxPlatformAuthor: index('idx_obs_platform_author')
      .on(table.platform, table.platformAuthorId, table.observedAt),
    idxObsType: index('idx_obs_type_time')
      .on(table.obsType, table.observedAt),
    idxCascadeRoot: index('idx_obs_cascade_root')
      .on(table.cascadeRootId, table.cascadeDepth),
    idxReplyTo: index('idx_obs_reply_to')
      .on(table.replyToId)
      .where(sql`reply_to_id IS NOT NULL`),
    idxRepostOf: index('idx_obs_repost_of')
      .on(table.repostOfId)
      .where(sql`repost_of_id IS NOT NULL`),
    idxStego: index('idx_obs_stego')
      .on(table.stegoFlag)
      .where(sql`stego_flag IN ('suspicious', 'confirmed_payload')`),
    idxDeleted: index('idx_obs_deleted')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NOT NULL`),
    idxTextHash: index('idx_obs_text_hash')
      .using('hash')
      .on(table.textHash),
    idxAuthorTime: index('idx_obs_author_time')
      .on(table.platformAuthorId, table.observedAt),
    idxCollector: index('idx_obs_collector')
      .on(table.firstCollectorId),

    // GIN indexes for array and trigram search
    idxHashtags: index('idx_obs_hashtags').using('gin').on(table.hashtags),
    idxUrls: index('idx_obs_urls').using('gin').on(table.urls),
    idxTextTrgm: index('idx_obs_text_trgm')
      .using('gin')
      .on(sql`text_excerpt gin_trgm_ops`),
    idxPlatformData: index('idx_obs_platform_data')
      .using('gin')
      .on(sql`platform_data jsonb_path_ops`),
  }),
);
