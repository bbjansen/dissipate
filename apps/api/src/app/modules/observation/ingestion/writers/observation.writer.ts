import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { ObservationItemDto } from '../../dto/request/observation-item.dto';

export interface ObservationWriteInput {
  item: ObservationItemDto;
  collectorId: string;
  receivedAt: string;
}

/**
 * Insert or update the canonical `observations` row. `observations` is
 * a TimescaleDB hypertable partitioned by `observed_at`, so the unique
 * index includes the partition key — all three columns participate in
 * the `ON CONFLICT` clause.
 *
 * - First sighting (cache miss + DB miss) → INSERT, return new id
 * - Duplicate (DB hit) → UPDATE collector_count + last_seen_at, no id
 */
@Injectable()
export class ObservationWriter {
  async insertFirstSighting(
    tx: EntityManager,
    input: ObservationWriteInput
  ): Promise<string | null> {
    const { item, collectorId, receivedAt } = input;
    const rows: Array<{ observation_id: string }> = await tx.query(
      `INSERT INTO observations (
         platform, platform_post_id, platform_author_id, observed_at,
         first_seen_at, last_seen_at, obs_type, dp_epsilon, first_collector_id,
         language, text_excerpt, text_hash, text_length,
         cc_who, cc_whom, cc_citing, cc_sentiment,
         cascade_depth, cascade_root_id, reply_to_id, repost_of_id,
         likes, reposts, replies, quotes, views, bookmarks,
         media_count, has_url, has_media, hashtags, urls,
         stego_flag, stego_score, source_app, conversation_id,
         possibly_sensitive, media_keys, platform_data
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
         $14, $15, $16, $17, $18, $19, $20, $21,
         $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32,
         $33, $34, $35, $36, $37, $38, $39
       )
       ON CONFLICT (platform, platform_post_id, observed_at) DO UPDATE SET
         collector_count = observations.collector_count + 1,
         last_seen_at = now(),
         updated_at = now()
       RETURNING observation_id`,
      [
        item.platform,
        item.platform_post_id,
        item.platform_author_id,
        new Date(item.observed_at),
        new Date(receivedAt),
        new Date(receivedAt),
        item.obs_type,
        item.dp_epsilon,
        collectorId,
        item.language ?? null,
        null, // text_excerpt: privacy — never persisted
        item.text_hash ?? null,
        item.text_length ?? null,
        item.cc_who ?? null,
        item.cc_whom ?? null,
        null, // cc_citing: privacy — never persisted
        item.cc_sentiment ?? null,
        item.cascade_depth ?? 0,
        item.cascade_root_id ?? null,
        item.reply_to_id ?? null,
        item.repost_of_id ?? null,
        item.likes ?? null,
        item.reposts ?? null,
        item.replies ?? null,
        item.quotes ?? null,
        item.views ?? null,
        item.bookmarks ?? null,
        item.media_count ?? 0,
        item.has_url ?? false,
        item.has_media ?? false,
        item.hashtags ?? [],
        item.urls ?? [],
        item.stego_flag ?? 'not_checked',
        item.stego_score ?? null,
        item.source_app ?? null,
        item.conversation_id ?? null,
        item.possibly_sensitive ?? null,
        item.media_keys ?? null,
        item.platform_data != null ? JSON.stringify(item.platform_data) : null,
      ]
    );
    return rows[0]?.observation_id ?? null;
  }

  async incrementDuplicate(
    tx: EntityManager,
    platform: string,
    platformPostId: string
  ): Promise<void> {
    await tx.query(
      `UPDATE observations
       SET collector_count = collector_count + 1,
           last_seen_at = now(),
           updated_at = now()
       WHERE platform = $1 AND platform_post_id = $2`,
      [platform, platformPostId]
    );
  }
}
