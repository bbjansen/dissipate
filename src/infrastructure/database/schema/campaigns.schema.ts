// src/infrastructure/database/schema/campaigns.schema.ts
import {
  pgTable, uuid, text, timestamp, smallint, integer, real, boolean, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, edgeTypeEnum, campaignStatusEnum } from './enums.schema';

export const campaigns = pgTable(
  'campaigns',
  {
    campaignId: uuid('campaign_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),

    name: text('name'),
    slug: text('slug').unique(),
    status: campaignStatusEnum('status').notNull().default('detected'),

    firstActivityAt: timestamp('first_activity_at', { withTimezone: true }).notNull(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull(),
    peakActivityAt: timestamp('peak_activity_at', { withTimezone: true }),
    durationHours: real('duration_hours'),

    accountCount: integer('account_count').default(0),
    observationCount: integer('observation_count').default(0),
    edgeCount: integer('edge_count').default(0),
    platformCount: smallint('platform_count').default(1),

    platforms: platformTypeEnum('platforms').array().notNull().default(sql`'{}'`),

    primaryNarratives: text('primary_narratives').array(),
    primaryHashtags: text('primary_hashtags').array(),
    primaryUrls: text('primary_urls').array(),
    targetEntities: text('target_entities').array(),
    languages: text('languages').array(),

    coordinationTypes: edgeTypeEnum('coordination_types').array().default(sql`'{}'`),
    meanTimeDeltaS: real('mean_time_delta_s'),
    // NOT NULL with default 0.0 — coordination score is always present.
    coordinationScore: real('coordination_score').notNull().default(0.0),

    confidenceStructural: real('confidence_structural'),
    confidenceTemporal: real('confidence_temporal'),
    confidenceContent: real('confidence_content'),
    confidenceBehavioral: real('confidence_behavioral'),

    // Self-referential supersession chain
    supersedesId: uuid('supersedes_id'),
    supersededById: uuid('superseded_by_id'),
    mergeSourceIds: uuid('merge_source_ids').array(),

    detectedBy: text('detected_by').notNull().default('system'),
    confirmedBy: text('confirmed_by'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),

    publicSummary: text('public_summary'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    reportUrl: text('report_url'),

    metadata: text('metadata').$type<Record<string, unknown>>(),
  },
  (table) => ({
    idxStatus: index('idx_campaigns_status').on(table.status, table.lastActivityAt),
    idxScore: index('idx_campaigns_score')
      .on(table.coordinationScore)
      .where(sql`status IN ('confirmed', 'under_review')`),
    idxPlatforms: index('idx_campaigns_platforms').using('gin').on(table.platforms),
    idxSupersedes: index('idx_campaigns_supersedes')
      .on(table.supersedesId)
      .where(sql`supersedes_id IS NOT NULL`),
    idxNarratives: index('idx_campaigns_narratives').using('gin').on(table.primaryNarratives),
    idxHashtags: index('idx_campaigns_hashtags').using('gin').on(table.primaryHashtags),
    idxTimeRange: index('idx_campaigns_time_range').on(table.firstActivityAt, table.lastActivityAt),
  }),
);

// Junction: which observations contribute evidence to which campaign.
// observation_id has NO foreign key to observations because the observations table is a
// hypertable with a composite PK (observation_id, observed_at). Junction rows are deleted
// before the parent observation in the GDPR cascade.
export const campaignObservations = pgTable(
  'campaign_observations',
  {
    campaignId: uuid('campaign_id').notNull()
      .references(() => campaigns.campaignId, { onDelete: 'cascade' }),
    observationId: uuid('observation_id').notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().default(sql`now()`),
    contributionWeight: real('contribution_weight').default(1.0),
    contributedEdgeTypes: edgeTypeEnum('contributed_edge_types').array(),
  },
  (table) => ({
    pk: { columns: [table.campaignId, table.observationId] },
    idxByCampaign: index('idx_co_by_campaign').on(table.campaignId, table.addedAt),
    idxByObservation: index('idx_co_by_observation').on(table.observationId),
  }),
);
