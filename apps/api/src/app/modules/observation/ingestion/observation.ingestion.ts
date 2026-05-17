import { Injectable, Logger, Inject } from '@nestjs/common';
import { sql, and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ObservationValidator } from '../validators/observation.validator';
import { ObservationDedupChecker } from '../dedup/observation-dedup.checker';
import { ObservationPublisher } from '../publishers/observation.publisher';
import { ObservationItemDto } from '../dto/request/observation-item.dto';
import { ObservationResultDto } from '../dto/response/batch-ingest-result.response.dto';
import { DRIZZLE_CONNECTION, EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { events } from '../../../../../../../infrastructure/database/schema/events.schema';
import { observations } from '../../../../../../../infrastructure/database/schema/observations.schema';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';

interface CollectorMeta {
  collector_id: string;
  tier: 'tier2' | 'tier3';
  trust_score: number;
}

@Injectable()
export class ObservationIngestion {
  private readonly logger = new Logger(ObservationIngestion.name);

  constructor(
    private readonly validator: ObservationValidator,
    private readonly dedupChecker: ObservationDedupChecker,
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    private readonly publisher: ObservationPublisher,
  ) {}

  async processItem(
    item: ObservationItemDto,
    collector: CollectorMeta,
    extensionVersion: string,
    index: number,
  ): Promise<ObservationResultDto> {
    const validationResult = this.validator.validate(item);
    if (!validationResult.valid) {
      return { index, status: 'rejected', observation_id: null, rejection_code: validationResult.rejection_code ?? null };
    }

    const { isDuplicate, contentHash } = await this.dedupChecker.check(item.platform, item.platform_author_id, item.platform_post_id);
    const receivedAt = new Date().toISOString();

    // Strip plaintext fields before storing in raw_payload (privacy invariant)
    const { text_excerpt, cc_citing, ...safePayload } = item;
    void text_excerpt; void cc_citing;

    // spec §9.1: event insert + observation insert + outbox insert MUST be atomic
    const { eventId, observationId } = await this.db.transaction(async (tx) => {
      // 1. Insert event row
      const [eventRow] = await tx.insert(events).values({
        collector_id: collector.collector_id,
        platform: item.platform,
        platform_post_id: item.platform_post_id,
        event_type: 'observation',
        payload_hash: contentHash,
        payload_size: JSON.stringify(item).length,
        deduplicated: isDuplicate,
        raw_payload: safePayload as unknown as Record<string, unknown>,
      }).returning();

      let obsId: string | null = null;

      if (!isDuplicate) {
        // 2. Insert observation row
        const [obsRow] = await tx.insert(observations).values({
          platform: item.platform,
          platform_post_id: item.platform_post_id,
          platform_author_id: item.platform_author_id,
          observed_at: new Date(item.observed_at),
          first_seen_at: new Date(receivedAt),
          last_seen_at: new Date(receivedAt),
          obs_type: item.obs_type,
          dp_epsilon: item.dp_epsilon,
          first_collector_id: collector.collector_id,
          language: item.language,
          text_excerpt: item.text_excerpt,
          text_hash: item.text_hash,
          text_length: item.text_length,
          cc_who: item.cc_who,
          cc_whom: item.cc_whom,
          cc_citing: item.cc_citing,
          cc_sentiment: item.cc_sentiment,
          cascade_depth: item.cascade_depth ?? 0,
          cascade_root_id: item.cascade_root_id,
          reply_to_id: item.reply_to_id ?? null,
          repost_of_id: item.repost_of_id ?? null,
          likes: item.likes,
          reposts: item.reposts,
          replies: item.replies,
          quotes: item.quotes,
          views: item.views,
          bookmarks: item.bookmarks,
          media_count: item.media_count ?? 0,
          has_url: item.has_url ?? false,
          has_media: item.has_media ?? false,
          hashtags: item.hashtags ?? [],
          urls: item.urls ?? [],
          stego_flag: item.stego_flag ?? 'not_checked',
          stego_score: item.stego_score,
          platform_data: item.platform_data ?? {},
        }).onConflictDoNothing({ target: [observations.platform, observations.platform_post_id] })
          .returning();
        obsId = obsRow?.observation_id ?? null;
      } else {
        await tx.update(observations)
          .set({
            collector_count: sql`${observations.collector_count} + 1`,
            last_seen_at: sql`now()`,
            updated_at: sql`now()`,
          })
          .where(and(eq(observations.platform, item.platform), eq(observations.platform_post_id, item.platform_post_id)));
      }

      // 3. Insert outbox row (ensures at-least-once delivery even if broker is down at publish time)
      await tx.insert(outbox).values({
        exchange: EXCHANGE.INGEST_RAW,
        routing_key: `${item.platform}.${collector.tier}`,
        payload: {
          event_id: eventRow!.event_id,
          collector_id: collector.collector_id,
          tier: collector.tier,
          platform: item.platform,
          observation: {
            platform_post_id: item.platform_post_id,
            platform_author_id: item.platform_author_id,
            platform: item.platform,
            observed_at: item.observed_at,
            obs_type: item.obs_type,
            dp_epsilon: item.dp_epsilon,
          },
          received_at: receivedAt,
          extension_version: extensionVersion,
          content_hash: contentHash,
          is_duplicate: isDuplicate,
          collector_trust_score: collector.trust_score,
        } as Record<string, unknown>,
      });

      return { eventId: eventRow!.event_id, observationId: obsId };
    });

    // 4. Publish to RabbitMQ AFTER transaction commits (outside tx)
    const rawMessage = {
      event_id: eventId,
      collector_id: collector.collector_id,
      tier: collector.tier,
      platform: item.platform as any,
      observation: {
        platform_post_id: item.platform_post_id,
        platform_author_id: item.platform_author_id,
        platform: item.platform,
        observed_at: item.observed_at,
        obs_type: item.obs_type,
        dp_epsilon: item.dp_epsilon,
      },
      received_at: receivedAt,
      extension_version: extensionVersion,
      content_hash: contentHash,
      is_duplicate: isDuplicate,
      collector_trust_score: collector.trust_score,
    };

    try {
      await this.publisher.publishToIngestRaw(rawMessage);
      if (!isDuplicate && observationId) {
        await this.publisher.publishToIngestValid({
          observation_id: observationId,
          event_id: eventId,
          collector_id: collector.collector_id,
          platform: item.platform as any,
          observation: {
            platform_post_id: item.platform_post_id,
            platform_author_id: item.platform_author_id,
            platform: item.platform,
            observed_at: item.observed_at,
            obs_type: item.obs_type,
            dp_epsilon: item.dp_epsilon,
          },
          received_at: receivedAt,
          is_first_seen: true,
          dp_epsilon: item.dp_epsilon,
          analysis_stages: ['graph_edges', 'url_resolution', 'temporal', 'cognitive', 'ml_score'],
        });
      }
    } catch (err) {
      // Outbox row was already written inside the transaction above — the OutboxPublisherJob
      // will retry delivery. Log and continue so the HTTP response is not affected.
      this.logger.warn(`Broker unavailable after transaction commit for event ${eventId} — outbox will relay`);
    }

    return {
      index,
      status: isDuplicate ? 'duplicate' : 'accepted',
      observation_id: observationId,
      rejection_code: null,
    };
  }
}
