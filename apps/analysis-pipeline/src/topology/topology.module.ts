import { Module } from '@nestjs/common';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';

export const EXCHANGE_NAMES = {
  INGEST_RAW:        'ingest.raw',
  INGEST_VALID:      'ingest.valid',
  ANALYSIS_FANOUT:   'analysis.fanout',
  ANALYSIS_READY:    'analysis.ready',
  ANALYSIS_COMPLETE: 'analysis.complete',
  ALERTS_TRIGGER:    'alerts.trigger',
  DLQ_QUARANTINE:    'dlq.quarantine',
  MODEL_EVENTS:      'model.events',
} as const;

export const QUEUE_NAMES = {
  DEDUP:         'q.dedup',
  TRUST_SCORE:   'q.trust_score',
  ALERT_PUSH:    'q.alert.push',
  QUARANTINE:    'q.quarantine',
} as const;

/**
 * Declares all exchanges and the three NestJS-owned queues with DLQ arguments.
 * Python workers declare their own queues at startup via aio-pika.
 *
 * All queues use quorum type for durability and x-delivery-limit enforcement.
 * Per-worker prefetch counts are set via named channels so each worker type
 * has independent flow control (spec §3.4):
 *   - DeduplicationWorker: prefetch 50
 *   - TrustScoringWorker:  prefetch 20
 *   - AlertPublisherWorker: prefetch 100
 */
@Module({
  imports: [
    RabbitMQModule.forRootAsync(RabbitMQModule, {
      useFactory: () => ({
        uri: process.env['RABBITMQ_URL'] ?? 'amqp://guest:guest@localhost:5672',
        exchanges: [
          { name: EXCHANGE_NAMES.INGEST_RAW,        type: 'topic',  options: { durable: true } },
          { name: EXCHANGE_NAMES.INGEST_VALID,       type: 'topic',  options: { durable: true } },
          { name: EXCHANGE_NAMES.ANALYSIS_FANOUT,    type: 'fanout', options: { durable: true } },
          { name: EXCHANGE_NAMES.ANALYSIS_READY,     type: 'topic',  options: { durable: true } },
          { name: EXCHANGE_NAMES.ANALYSIS_COMPLETE,  type: 'topic', options: { durable: true } },
          { name: EXCHANGE_NAMES.ALERTS_TRIGGER,     type: 'topic', options: { durable: true } },
          { name: EXCHANGE_NAMES.DLQ_QUARANTINE,     type: 'fanout', options: { durable: true } },
          { name: EXCHANGE_NAMES.MODEL_EVENTS,       type: 'topic', options: { durable: true } },
        ],
        channels: {
          'dedup-channel':  { prefetchCount: 50,  default: false },
          'trust-channel':  { prefetchCount: 20,  default: false },
          'alert-channel':  { prefetchCount: 100, default: false },
        },
        queues: [
          {
            name: QUEUE_NAMES.DEDUP,
            options: {
              durable: true,
              arguments: {
                'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
                'x-dead-letter-routing-key': `${QUEUE_NAMES.DEDUP}.dead`,
                'x-message-ttl': 86400000,
                'x-delivery-limit': 3,
                'x-queue-type': 'quorum',
              },
            },
            bindingOptions: {
              exchange: EXCHANGE_NAMES.ANALYSIS_FANOUT,
              routingKey: '',
            },
          },
          {
            name: QUEUE_NAMES.TRUST_SCORE,
            options: {
              durable: true,
              arguments: {
                'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
                'x-dead-letter-routing-key': `${QUEUE_NAMES.TRUST_SCORE}.dead`,
                'x-message-ttl': 86400000,
                'x-delivery-limit': 3,
                'x-queue-type': 'quorum',
              },
            },
            bindingOptions: {
              exchange: EXCHANGE_NAMES.ANALYSIS_FANOUT,
              routingKey: '',
            },
          },
          {
            name: QUEUE_NAMES.ALERT_PUSH,
            options: {
              durable: true,
              arguments: {
                'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
                'x-dead-letter-routing-key': `${QUEUE_NAMES.ALERT_PUSH}.dead`,
                'x-message-ttl': 86400000,
                'x-delivery-limit': 3,
                'x-queue-type': 'quorum',
              },
            },
            bindingOptions: {
              exchange: EXCHANGE_NAMES.ALERTS_TRIGGER,
              routingKey: '#',
            },
          },
          {
            name: QUEUE_NAMES.QUARANTINE,
            options: {
              durable: true,
              arguments: { 'x-queue-type': 'quorum' },
            },
            bindingOptions: {
              exchange: EXCHANGE_NAMES.DLQ_QUARANTINE,
              routingKey: '#',
            },
          },
        ],
        connectionInitOptions: { wait: false },
      }),
    }),
  ],
  exports: [RabbitMQModule],
})
export class TopologyModule {}
