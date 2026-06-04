import { Injectable, Logger } from '@nestjs/common';
import { ObservationPublisher } from '../publishers/observation.publisher.js';
import { StegoTriage } from '../../../../../../../libs/domain/src/enums/stego-triage.enum';
import type { ObservationItemDto } from '../dto/request/observation-item.dto';
import type { IngestRawMessage } from '../../../../../../../libs/queues/src/schemas/ingest-raw.message';

export interface DispatchInput {
  item: ObservationItemDto;
  eventId: string;
  observationId: string | null;
  collectorId: string;
  collectorTrustScore: number;
  extensionVersion: string;
  receivedAt: string;
  contentHash: string;
  isDuplicate: boolean;
  tier: 2 | 3;
}

/**
 * After the ingest transaction commits, dispatches the observation to
 * RabbitMQ. Publishes are best-effort here — the outbox row written
 * inside the transaction (see {@link OutboxWriter}) guarantees the
 * message is eventually delivered by `OutboxPublisherJob` even if the
 * broker is unreachable right now.
 */
@Injectable()
export class ObservationPublishDispatcher {
  private readonly logger = new Logger(ObservationPublishDispatcher.name);

  constructor(private readonly publisher: ObservationPublisher) {}

  async dispatch(input: DispatchInput): Promise<void> {
    const { item, eventId, observationId, isDuplicate, tier } = input;

    const rawMessage: IngestRawMessage = {
      event_id: eventId,
      collector_id: input.collectorId,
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
      received_at: input.receivedAt,
      extension_version: input.extensionVersion,
      content_hash: input.contentHash,
      is_duplicate: isDuplicate,
      collector_trust_score: input.collectorTrustScore,
      trace_id: null,
    };

    try {
      await this.publisher.publishToIngestRaw(rawMessage);
      if (!isDuplicate && observationId) {
        await this.publisher.publishToIngestValid(
          this.buildValidMessage(input, eventId, observationId, tier)
        );
      }
    } catch (err) {
      // Outbox row was already written inside the transaction — the
      // OutboxPublisherJob will retry delivery. Log and continue so
      // the HTTP response is not affected.
      this.logger.warn(
        `Broker unavailable after transaction commit for event ${eventId} — outbox will relay`
      );
      void err;
    }
  }

  // eslint-disable-next-line max-params -- internal builder; structural payload shaping only.
  private buildValidMessage(
    input: DispatchInput,
    eventId: string,
    observationId: string,
    tier: 2 | 3
  ): Parameters<ObservationPublisher['publishToIngestValid']>[0] {
    const { item, receivedAt, collectorId, collectorTrustScore } = input;
    return {
      observation_id: observationId,
      event_id: eventId,
      collector_id: collectorId,
      collector_trust_score: collectorTrustScore,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- type-erased platform tag matches message contract.
      platform: item.platform as any,
      tier: `tier${tier}` as 'tier2' | 'tier3',
      received_at: receivedAt,
      is_first_seen: true,
      dp_epsilon: item.dp_epsilon,
      analysis_stages:
        tier >= 3
          ? ['graph_edges', 'url_resolution', 'temporal', 'cognitive', 'ml_score']
          : ['graph_edges', 'url_resolution', 'temporal', 'ml_score'],
      platform_post_id: item.platform_post_id,
      platform_author_id: item.platform_author_id,
      observed_at: item.observed_at,
      obs_type: item.obs_type,
      text_hash: item.text_hash ?? null,
      text_length: item.text_length ?? null,
      text_excerpt: item.text_excerpt ?? null,
      language: item.language ?? null,
      likes: item.likes ?? 0,
      reposts: item.reposts ?? 0,
      replies: item.replies ?? 0,
      quotes: item.quotes ?? 0,
      views: item.views ?? 0,
      hashtags: item.hashtags ?? [],
      urls: item.urls ?? [],
      cascade_depth: item.cascade_depth ?? 0,
      cascade_root_id: item.cascade_root_id ?? null,
      reply_to_id: item.reply_to_id ?? null,
      media_count: item.media_count ?? 0,
      has_url: item.has_url ?? false,
      has_media: item.has_media ?? false,
      stego_flag:
        item.stego_flag === StegoTriage.SUSPICIOUS || item.stego_flag === StegoTriage.CONFIRMED,
      stego_score: item.stego_score ?? null,
      account_creation_date: item.account_creation_date ?? null,
      followers: item.followers ?? 0,
      following: item.following ?? 0,
      posting_regularity: item.posting_regularity ?? null,
    };
  }
}
