import { Injectable, Logger, Inject } from '@nestjs/common';
import { sql, and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ObservationValidator } from '../validators/observation.validator';
import { ObservationDedupChecker } from '../dedup/observation-dedup.checker';
import { ObservationPublisher } from '../publishers/observation.publisher';
import { ObservationItemDto } from '../dto/request/observation-item.dto';
import { ObservationResultDto } from '../dto/response/batch-ingest-result.response.dto';
import { DRIZZLE_CONNECTION, EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { collectors } from '../../../../../../../infrastructure/database/schema/collectors.schema';
import { events } from '../../../../../../../infrastructure/database/schema/events.schema';
import { observations } from '../../../../../../../infrastructure/database/schema/observations.schema';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';
import { StegoTriage } from '../../../../../../../libs/domain/src/enums/stego-triage.enum';
import type { IngestRawMessage } from '../../../../../../../libs/queues/src/schemas/ingest-raw.message';
import { EpsilonBudgetService } from '../budget/epsilon-budget.service';
import { EpsilonBudgetExhaustedException } from '../budget/epsilon-budget-exhausted.exception';
import { IngestionMetrics } from '../metrics/ingestion.metrics';

interface CollectorMeta {
  collector_id: string;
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
    private readonly epsilonBudget: EpsilonBudgetService,
    private readonly metrics: IngestionMetrics,
  ) {}

  async processItem(
    item: ObservationItemDto,
    collector: CollectorMeta,
    extensionVersion: string,
    index: number,
    tier: 2 | 3 = 3,
  ): Promise<ObservationResultDto> {
    const validationResult = this.validator.validate(item);
    if (!validationResult.valid) {
      return { index, status: 'rejected', observation_id: null, rejection_code: validationResult.rejection_code ?? null };
    }

    // Finding #7: DP epsilon budget enforcement. Atomically spend `dp_epsilon`
    // from the collector's daily budget. Exceeded budget -> HTTP 429 with
    // Retry-After (handled by the controller from the thrown exception).
    const spend = await this.epsilonBudget.spend(collector.collector_id, item.dp_epsilon);
    if (!spend.allowed) {
      this.metrics.incObservationsRejected('budget_exhausted');
      throw new EpsilonBudgetExhaustedException({
        collectorId: collector.collector_id,
        epsilonRequested: item.dp_epsilon,
        epsilonSpent: spend.epsilonSpentAfter,
        epsilonCap: spend.epsilonCap,
        retryAfterSeconds: spend.retryAfterSeconds,
      });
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

      // 2. Upsert account row — ensures downstream workers can find the author
      await tx.execute(sql`
        INSERT INTO accounts (platform_author_id, platform, first_seen_at, last_seen_at, observation_count)
        VALUES (${item.platform_author_id}, ${item.platform}, now(), now(), 1)
        ON CONFLICT (platform_author_id) DO UPDATE SET
          last_seen_at = now(),
          observation_count = accounts.observation_count + 1,
          updated_at = now()
      `);

      let obsId: string | null = null;

      if (!isDuplicate) {
        // 3. Insert observation row
        const [obsRow] = await tx.insert(observations).values({
          platform: item.platform as any,
          platform_post_id: item.platform_post_id,
          platform_author_id: item.platform_author_id,
          observed_at: new Date(item.observed_at),
          first_seen_at: new Date(receivedAt),
          last_seen_at: new Date(receivedAt),
          obs_type: item.obs_type,
          dp_epsilon: item.dp_epsilon,
          first_collector_id: collector.collector_id,
          language: item.language,
          text_excerpt: null, // Privacy: text is processed in-flight by LLM, never persisted
          text_hash: item.text_hash,
          text_length: item.text_length,
          cc_who: item.cc_who,
          cc_whom: item.cc_whom,
          cc_citing: null, // Privacy: cc_citing is stripped from raw_payload (line 48), never persisted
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
          stego_flag: (item.stego_flag ?? 'not_checked') as any,
          stego_score: item.stego_score,
          source_app: item.source_app ?? null,
          conversation_id: item.conversation_id ?? null,
          possibly_sensitive: item.possibly_sensitive ?? null,
          media_keys: item.media_keys ?? null,
          platform_data: item.platform_data != null ? JSON.stringify(item.platform_data) : null,
        }).onConflictDoUpdate({
          // observations is a TimescaleDB hypertable partitioned by observed_at;
          // the unique index (uq_observations_platform_post) must include the
          // partition key, so all three columns are required for ON CONFLICT.
          target: [observations.platform, observations.platform_post_id, observations.observed_at],
          set: {
            collector_count: sql`${observations.collector_count} + 1`,
            last_seen_at: sql`now()`,
            updated_at: sql`now()`,
          },
        }).returning();
        obsId = obsRow?.observation_id ?? null;
      } else {
        await tx.update(observations)
          .set({
            collector_count: sql`${observations.collector_count} + 1`,
            last_seen_at: sql`now()`,
            updated_at: sql`now()`,
          })
          .where(and(eq(observations.platform, item.platform as any), eq(observations.platform_post_id, item.platform_post_id)));
      }

      // 3. Update collector stats atomically
      await tx.update(collectors)
        .set({
          total_submissions:    sql`${collectors.total_submissions} + 1`,
          accepted_submissions: isDuplicate ? sql`${collectors.accepted_submissions}` : sql`${collectors.accepted_submissions} + 1`,
          unique_observations:  isDuplicate ? sql`${collectors.unique_observations}` : sql`${collectors.unique_observations} + 1`,
          last_active_at:       sql`now()`,
          updated_at:           sql`now()`,
        })
        .where(eq(collectors.collector_id, collector.collector_id));

      // 4. Insert outbox row (ensures at-least-once delivery even if broker is down at publish time)
      await tx.insert(outbox).values({
        exchange: EXCHANGE.INGEST_RAW,
        routing_key: `${item.platform}.tier${tier}`,
        payload: {
          event_id: eventRow!.event_id,
          collector_id: collector.collector_id,
          tier: `tier${tier}`,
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
          trace_id: null,
        } as Record<string, unknown>,
      });

      return { eventId: eventRow!.event_id as string, observationId: obsId };
    });

    // 4. Publish to RabbitMQ AFTER transaction commits (outside tx)
    const rawMessage: IngestRawMessage = {
      event_id: eventId,
      collector_id: collector.collector_id,
      tier: `tier${tier}` as 'tier2' | 'tier3',
      platform: item.platform as unknown as IngestRawMessage['platform'],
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
      trace_id: null,
    };

    try {
      await this.publisher.publishToIngestRaw(rawMessage);
      if (!isDuplicate && observationId) {
        await this.publisher.publishToIngestValid({
          observation_id: observationId,
          event_id: eventId,
          collector_id: collector.collector_id,
          collector_trust_score: collector.trust_score,
          platform: item.platform as any,
          tier: `tier${tier}` as 'tier2' | 'tier3',
          received_at: receivedAt,
          is_first_seen: true,
          dp_epsilon: item.dp_epsilon,
          analysis_stages: tier >= 3
            ? ['graph_edges', 'url_resolution', 'temporal', 'cognitive', 'ml_score']
            : ['graph_edges', 'url_resolution', 'temporal', 'ml_score'],

          platform_post_id:    item.platform_post_id,
          platform_author_id:  item.platform_author_id,
          observed_at:         item.observed_at,
          obs_type:            item.obs_type,

          text_hash:           item.text_hash ?? null,
          text_length:         item.text_length ?? null,
          text_excerpt:        item.text_excerpt ?? null,
          language:            item.language ?? null,

          likes:               item.likes ?? 0,
          reposts:             item.reposts ?? 0,
          replies:             item.replies ?? 0,
          quotes:              item.quotes ?? 0,
          views:               item.views ?? 0,

          hashtags:            item.hashtags ?? [],
          urls:                item.urls ?? [],
          cascade_depth:       item.cascade_depth ?? 0,
          cascade_root_id:     item.cascade_root_id ?? null,
          reply_to_id:         item.reply_to_id ?? null,
          media_count:         item.media_count ?? 0,
          has_url:             item.has_url ?? false,
          has_media:           item.has_media ?? false,

          stego_flag:          item.stego_flag === StegoTriage.SUSPICIOUS || item.stego_flag === StegoTriage.CONFIRMED,
          stego_score:         item.stego_score ?? null,

          account_creation_date: item.account_creation_date ?? null,
          followers:           item.followers ?? 0,
          following:           item.following ?? 0,
          posting_regularity:  item.posting_regularity ?? null,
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
