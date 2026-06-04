import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ObservationValidator } from '../validators/observation.validator';
import { ObservationDedupChecker } from '../dedup/observation-dedup.checker';
import { ObservationPublisher } from '../publishers/observation.publisher';
import { ObservationItemDto } from '../dto/request/observation-item.dto';
import { ObservationResultDto } from '../dto/response/batch-ingest-result.response.dto';
import { EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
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
    @InjectDataSource() private readonly ds: DataSource,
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
    const { eventId, observationId } = await this.ds.transaction(async (tx: EntityManager) => {
      // 1. Insert event row
      const eventRows: Array<{ event_id: string }> = await tx.query(
        `INSERT INTO events_log
           (collector_id, platform, platform_post_id, event_type, payload_hash, payload_size, deduplicated, raw_payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING event_id`,
        [
          collector.collector_id,
          item.platform,
          item.platform_post_id,
          'observation',
          contentHash,
          JSON.stringify(item).length,
          isDuplicate,
          JSON.stringify(safePayload),
        ],
      );
      const eventRowId = eventRows[0]?.event_id;
      if (!eventRowId) {
        throw new Error('Failed to insert event_log row');
      }

      // 2. Upsert account row — ensures downstream workers can find the author
      await tx.query(
        `INSERT INTO accounts (platform_author_id, platform, first_seen_at, last_seen_at, observation_count)
         VALUES ($1, $2, now(), now(), 1)
         ON CONFLICT (platform_author_id) DO UPDATE SET
           last_seen_at = now(),
           observation_count = accounts.observation_count + 1,
           updated_at = now()`,
        [item.platform_author_id, item.platform],
      );

      let obsId: string | null = null;

      if (!isDuplicate) {
        // 3. Insert observation row — observations is a TimescaleDB hypertable
        // partitioned by observed_at; the unique index must include the partition
        // key so all three columns are part of ON CONFLICT.
        const obsRows: Array<{ observation_id: string }> = await tx.query(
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
            collector.collector_id,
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
          ],
        );
        obsId = obsRows[0]?.observation_id ?? null;
      } else {
        await tx.query(
          `UPDATE observations
           SET collector_count = collector_count + 1,
               last_seen_at = now(),
               updated_at = now()
           WHERE platform = $1 AND platform_post_id = $2`,
          [item.platform, item.platform_post_id],
        );
      }

      // 3. Update collector stats atomically
      await tx.query(
        `UPDATE collectors
         SET total_submissions = total_submissions + 1,
             accepted_submissions = accepted_submissions + (CASE WHEN $1 THEN 0 ELSE 1 END),
             unique_observations = unique_observations + (CASE WHEN $1 THEN 0 ELSE 1 END),
             last_active_at = now(),
             updated_at = now()
         WHERE collector_id = $2`,
        [isDuplicate, collector.collector_id],
      );

      // 4. Insert outbox row (ensures at-least-once delivery even if broker is down at publish time)
      const outboxPayload = {
        event_id: eventRowId,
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
      };
      await tx.query(
        `INSERT INTO outbox (exchange, routing_key, payload)
         VALUES ($1, $2, $3::jsonb)`,
        [
          EXCHANGE.INGEST_RAW,
          `${item.platform}.tier${tier}`,
          JSON.stringify(outboxPayload),
        ],
      );

      return { eventId: eventRowId, observationId: obsId };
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
      void err;
    }

    return {
      index,
      status: isDuplicate ? 'duplicate' : 'accepted',
      observation_id: observationId,
      rejection_code: null,
    };
  }
}
