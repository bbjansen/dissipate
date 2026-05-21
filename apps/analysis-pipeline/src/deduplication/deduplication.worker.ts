import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject } from '@nestjs/common';
import { DEDUPLICATION_REPO } from './deduplication-repo.token';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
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
    payload: ObservationPayload;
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
  like_count: number;
  repost_count: number;
  reply_count: number;
  text_length: number;
  hashtags: string[];
  urls: string[];
  has_media: boolean;
  media_urls: string[];
  collector_id: string;
  collector_trust_score: number;
  dp_epsilon: number;
}

@Injectable()
export class DeduplicationWorker extends BaseWorker implements OnModuleInit, OnModuleDestroy {
  readonly queueName = QUEUE_NAMES.DEDUP;
  private readonly logger = new Logger(DeduplicationWorker.name);
  private channel: amqp.Channel | null = null;

  constructor(
    @Inject(DEDUPLICATION_REPO) private readonly repo: DeduplicationRepository,
    private readonly rabbitmq: RabbitmqService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    this.channel = await this.rabbitmq.createConsumerChannel();
    await this.channel.prefetch(50);
    await this.channel.consume(this.queueName, async (msg) => {
      if (!msg) return;
      try {
        const payload: ObservationPayload = JSON.parse(msg.content.toString()) as ObservationPayload;
        await this.handleDedup(payload);
        this.channel!.ack(msg);
      } catch (err) {
        this.logger.error(`DeduplicationWorker error: ${(err as Error).message}`);
        // Requeue on first attempt so the message gets another chance;
        // discard (no requeue) only when already redelivered to avoid infinite loops.
        const requeue = !msg.fields.redelivered;
        this.channel!.nack(msg, false, requeue);
      }
    });
    this.logger.log('DeduplicationWorker consuming from ' + this.queueName);
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    this.channel = null;
  }

  async handleDedup(payload: ObservationPayload): Promise<void> {
    const { isNew } = await this.repo.upsertObservation(payload);
    this.logger.log(`handleDedup: obs=${payload.observation_id} platform=${payload.platform} isNew=${isNew}`);

    await this.repo.insertEvent({
      observation_id: payload.observation_id,
      event_type:     'received',
      deduplicated:   !isNew,
      payload,
    });

    if (isNew) {
      this.logger.log(`Publishing to analysis.ready: ${payload.observation_id}`);

      // AnalysisReadyMessage format expected by Python feature workers
      const analysisReady = {
        observation_id:  payload.observation_id,
        platform:        payload.platform,
        analysis_stages: payload.analysis_stages ?? ['graph_edges', 'temporal', 'cognitive', 'clip', 'stego', 'ml_score'],
        priority:        5,
        trace_id:        null,
        // Transient text — carried in-flight for LLM enrichment, never persisted
        text_excerpt:    payload.text_excerpt ?? null,
        text_length:     payload.text_length ?? null,
        language:        payload.language ?? null,
      };

      await this.repo.insertOutboxEntry({
        exchange:    EXCHANGE_NAMES.ANALYSIS_READY,
        routing_key: `${payload.platform}.${payload.tier}`,
        payload:     analysisReady,
      });

      await this.rabbitmq.publishToExchange(
        EXCHANGE_NAMES.ANALYSIS_READY,
        `${payload.platform}.${payload.tier}`,
        analysisReady,
      );
    }
  }
}
