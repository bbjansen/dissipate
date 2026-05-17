// src/infrastructure/database/schema/edges.schema.ts
import {
  pgTable, uuid, text, timestamp, decimal, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, edgeTypeEnum } from './enums.schema';
import { campaigns } from './campaigns.schema';

export const edges = pgTable(
  'edges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // References accounts.platform_author_id (text HMAC pseudonym), not accounts.id.
    // No FK constraint enforced at DB level — join on text equality.
    sourcePlatformAuthorId: text('source_platform_author_id').notNull(),
    targetPlatformAuthorId: text('target_platform_author_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    edgeType: edgeTypeEnum('edge_type').notNull(),
    weight: decimal('weight', { precision: 8, scale: 6 }).notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    windowEnd: timestamp('window_end', { withTimezone: true }).notNull(),
    campaignId: uuid('campaign_id')
      .references(() => campaigns.campaignId, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => ({
    idxSource: index('idx_edges_source').on(table.sourcePlatformAuthorId, table.createdAt),
    idxTarget: index('idx_edges_target').on(table.targetPlatformAuthorId, table.createdAt),
    idxCampaignSource: index('idx_edges_campaign_source')
      .on(table.campaignId, table.sourcePlatformAuthorId)
      .where(sql`campaign_id IS NOT NULL`),
    idxEdgeType: index('idx_edges_type').on(table.edgeType, table.createdAt),
    idxWindow: index('idx_edges_window').on(table.windowStart, table.windowEnd),
  }),
);
