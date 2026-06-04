import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';

/**
 * RabbitMQ topology — the single source of truth.
 *
 * All exchanges, queues, and bindings are declared here at application
 * startup via the centralised :class:`RabbitmqPublisher`.  No JSON
 * definition file is loaded by the broker; if a queue is referenced by
 * runtime code it must appear here, and Python workers idempotently
 * re-declare their consumer queue as a defence-in-depth measure.
 */
export const EXCHANGE_NAMES = {
  INGEST_RAW: 'ingest.raw',
  INGEST_VALID: 'ingest.valid',
  ANALYSIS_FANOUT: 'analysis.fanout',
  ANALYSIS_READY: 'analysis.ready',
  ANALYSIS_COMPLETE: 'analysis.complete',
  ALERTS_TRIGGER: 'alerts.trigger',
  PUSH_DELIVER: 'push.deliver',
  DLQ_QUARANTINE: 'dlq.quarantine',
  MODEL_EVENTS: 'model.events',
  DELETION: 'dissipate.deletion',
  ANALYSIS_DEEP: 'analysis.deep',
  CAMPAIGNS: 'campaigns',
} as const;

export const QUEUE_NAMES = {
  VALIDATE: 'q.validate',
  DEDUP: 'q.dedup',
  TRUST_SCORE: 'q.trust_score',
  FEATURE_GRAPH: 'q.feature.graph',
  FEATURE_TEMPORAL: 'q.feature.temporal',
  FEATURE_COGNITIVE: 'q.feature.cognitive',
  FEATURE_CLIP: 'q.feature.clip',
  FEATURE_STEGO: 'q.feature.stego',
  FEATURE_ML_SCORE: 'q.feature.ml_score',
  FEATURE_URL: 'q.feature.url',
  FEATURE_LLM: 'q.feature.llm',
  ALERT_PUSH: 'q.alert.push',
  PUSH_DELIVER: 'q.push.deliver',
  GRAPH_SYNC: 'q.graph.sync',
  RADAR_EVALUATE: 'q.radar.evaluate',
  QUARANTINE: 'q.quarantine',
  DEEP_ANALYSIS: 'q.deep_analysis',
} as const;

/**
 * Declares all exchanges, queues, and bindings on startup.
 * Quorum queues are used for durability and ``x-delivery-limit`` enforcement.
 * Per-worker prefetch is configured by each worker's consumer channel.
 */
@Module({})
export class TopologyModule implements OnModuleInit {
  private readonly logger = new Logger(TopologyModule.name);

  constructor(private readonly rabbitmq: RabbitmqPublisher) {}

  async onModuleInit(): Promise<void> {
    await this.declareTopology();
    this.logger.log('RabbitMQ topology declared');
  }

  private async declareTopology(): Promise<void> {
    // Exchanges
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.INGEST_RAW, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.INGEST_VALID, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ANALYSIS_FANOUT, 'fanout');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ANALYSIS_READY, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ANALYSIS_COMPLETE, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ALERTS_TRIGGER, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.PUSH_DELIVER, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.DLQ_QUARANTINE, 'fanout');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.MODEL_EVENTS, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.DELETION, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ANALYSIS_DEEP, 'topic');
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.CAMPAIGNS, 'topic');

    // Queues with quorum type and DLQ routing
    const dlqArgs = (queue: string) => ({
      'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
      'x-dead-letter-routing-key': `${queue}.dead`,
      'x-message-ttl': 86_400_000,
      'x-delivery-limit': 3,
      'x-queue-type': 'quorum',
    });

    // Ingestion pipeline queues
    await this.rabbitmq.assertQueue(QUEUE_NAMES.VALIDATE, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.VALIDATE),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.DEDUP, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.DEDUP),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.TRUST_SCORE, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.TRUST_SCORE),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.ALERT_PUSH, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.ALERT_PUSH),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.PUSH_DELIVER, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.PUSH_DELIVER),
    });

    // Quarantine is the catch-all dead-letter sink — no further DLQ.
    await this.rabbitmq.assertQueue(QUEUE_NAMES.QUARANTINE, {
      durable: true,
      arguments: { 'x-queue-type': 'quorum' },
    });

    // Feature extraction queues (consumed by Python workers)
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_GRAPH, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_GRAPH),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_TEMPORAL, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_TEMPORAL),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_COGNITIVE, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_COGNITIVE),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_CLIP, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_CLIP),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_STEGO, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_STEGO),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_ML_SCORE, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_ML_SCORE),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_URL, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_URL),
    });
    await this.rabbitmq.assertQueue(QUEUE_NAMES.FEATURE_LLM, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.FEATURE_LLM),
    });

    // Tier 2 deep analysis queue
    await this.rabbitmq.assertQueue(QUEUE_NAMES.DEEP_ANALYSIS, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.DEEP_ANALYSIS),
    });

    // Radar — watchlist evaluation queue.
    await this.rabbitmq.assertQueue(QUEUE_NAMES.RADAR_EVALUATE, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.RADAR_EVALUATE),
    });

    // Graph sync — consumed by the data-collector. Quorum queues do not
    // support x-max-priority; consumer-side ordering by event type is used.
    await this.rabbitmq.assertQueue(QUEUE_NAMES.GRAPH_SYNC, {
      durable: true,
      arguments: dlqArgs(QUEUE_NAMES.GRAPH_SYNC),
    });

    // Exchange-to-exchange: validated observations flow into the analysis fanout.
    await this.rabbitmq.bindExchange(
      EXCHANGE_NAMES.ANALYSIS_FANOUT,
      EXCHANGE_NAMES.INGEST_VALID,
      '#'
    );

    // Queue bindings — ingestion pipeline
    await this.rabbitmq.bindQueue(
      QUEUE_NAMES.VALIDATE,
      EXCHANGE_NAMES.INGEST_RAW,
      'observation.raw'
    );
    await this.rabbitmq.bindQueue(QUEUE_NAMES.DEDUP, EXCHANGE_NAMES.ANALYSIS_FANOUT, '');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.TRUST_SCORE, EXCHANGE_NAMES.ANALYSIS_FANOUT, '');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.ALERT_PUSH, EXCHANGE_NAMES.ALERTS_TRIGGER, 'alert.#');
    await this.rabbitmq.bindQueue(
      QUEUE_NAMES.RADAR_EVALUATE,
      EXCHANGE_NAMES.ALERTS_TRIGGER,
      'alert.#'
    );
    await this.rabbitmq.bindQueue(QUEUE_NAMES.PUSH_DELIVER, EXCHANGE_NAMES.PUSH_DELIVER, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.QUARANTINE, EXCHANGE_NAMES.DLQ_QUARANTINE, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.DEEP_ANALYSIS, EXCHANGE_NAMES.ANALYSIS_DEEP, '#');

    // Queue bindings — feature extraction (all bind to analysis.ready)
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_GRAPH, EXCHANGE_NAMES.ANALYSIS_READY, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_TEMPORAL, EXCHANGE_NAMES.ANALYSIS_READY, '#');
    await this.rabbitmq.bindQueue(
      QUEUE_NAMES.FEATURE_COGNITIVE,
      EXCHANGE_NAMES.ANALYSIS_READY,
      '#'
    );
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_CLIP, EXCHANGE_NAMES.ANALYSIS_READY, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_STEGO, EXCHANGE_NAMES.ANALYSIS_READY, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_ML_SCORE, EXCHANGE_NAMES.ANALYSIS_READY, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_URL, EXCHANGE_NAMES.ANALYSIS_READY, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.FEATURE_LLM, EXCHANGE_NAMES.ANALYSIS_READY, '#');
  }
}
