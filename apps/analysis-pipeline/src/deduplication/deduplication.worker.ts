import { Injectable } from '@nestjs/common';
import { RabbitSubscribe, AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { BaseWorker } from '../common/base.worker';
import { ObservationPayload } from '../common/observation-payload.interface';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../topology/topology.module';

export interface UpsertResult {
  isNew: boolean;
}

export interface DeduplicationRepository {
  upsertObservation(payload: ObservationPayload): Promise<UpsertResult>;
  insertEvent(event: {
    observation_id: string;
    event_type: string;
    deduplicated: boolean;
  }): Promise<void>;
  insertOutboxEntry(entry: { exchange: string; routing_key: string; payload: unknown }): Promise<void>;
}

/**
 * Full event payload published to analysis.ready when a new observation is
 * inserted. All fields are required by downstream workers (spec §6.1).
 */
export interface ObservationCreatedEvent {
  observation_id: string;
  platform: string;
  platform_post_id: string;
  platform_author_id: string;
  observed_at: string;
  content_type: string;
  // engagement
  like_count: number;
  repost_count: number;
  reply_count: number;
  // text
  text_length: number;
  hashtags: string[];
  urls: string[];
  // media
  has_media: boolean;
  media_urls: string[];
  // collector
  collector_id: string;
  collector_trust_score: number;
  dp_epsilon: number;
}

@Injectable()
export class DeduplicationWorker extends BaseWorker {
  readonly queueName = QUEUE_NAMES.DEDUP;

  constructor(
    private readonly repo: DeduplicationRepository,
    private readonly amqp: AmqpConnection,
  ) {
    super();
  }

  @RabbitSubscribe({
    exchange: EXCHANGE_NAMES.ANALYSIS_FANOUT,
    routingKey: '',
    queue: QUEUE_NAMES.DEDUP,
    channel: 'dedup-channel',
    queueOptions: {
      durable: true,
      arguments: {
        'x-queue-type': 'quorum',
        'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
        'x-dead-letter-routing-key': `${QUEUE_NAMES.DEDUP}.dead`,
        'x-message-ttl': 86400000,
        'x-delivery-limit': 3,
      },
    },
  })
  async handleDedup(payload: ObservationPayload): Promise<void> {
    const { isNew } = await this.repo.upsertObservation(payload);

    await this.repo.insertEvent({
      observation_id: payload.observation_id,
      event_type: 'received',
      deduplicated: !isNew,
    });

    if (isNew) {
      const event: ObservationCreatedEvent = {
        observation_id: payload.observation_id,
        platform: payload.platform,
        platform_post_id: payload.platform_post_id,
        platform_author_id: payload.platform_author_id,
        observed_at: payload.observed_at,
        content_type: payload.has_media ? 'media' : 'text',
        // engagement
        like_count: payload.likes,
        repost_count: payload.reposts,
        reply_count: payload.replies,
        // text
        text_length: payload.text_length ?? 0,
        hashtags: payload.hashtags,
        urls: payload.urls,
        // media
        has_media: payload.has_media,
        media_urls: [],  // populated by CollectorService when media is present
        // collector
        collector_id: payload.collector_id,
        collector_trust_score: payload.collector_trust_score,
        dp_epsilon: 0.5,  // default DP epsilon per spec §2.5; overridden by tier config
      };

      await this.repo.insertOutboxEntry({
        exchange: EXCHANGE_NAMES.ANALYSIS_READY,
        routing_key: `${payload.platform}.${payload.tier}`,
        payload: event,
      });

      await this.amqp.publish(
        EXCHANGE_NAMES.ANALYSIS_READY,
        `${payload.platform}.${payload.tier}`,
        event,
      );
    }
  }
}
