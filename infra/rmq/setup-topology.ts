// RabbitMQ topology setup. Run as a one-shot init container before any
// consumer starts. Declares all exchanges, queues, and bindings used by the
// analysis pipeline, Python workers, and gateway services.
//
// Why a dedicated service: queue arguments (quorum vs classic, TTL, DLQ
// routing) must be set at creation. Once a queue exists, the FIRST set of
// arguments wins; any consumer that later declares the same queue with
// different args gets a PRECONDITION_FAILED. By running this script BEFORE
// every other service (db-init pattern), each consumer can safely re-declare
// with `passive: true` and just verify the queue is there.
//
// This file is the single source of truth for queue topology. Mirrors
// apps/analysis-pipeline/src/topology/topology.module.ts and must stay in
// sync with it.
//
//   node -r @swc-node/register infra/rmq/setup-topology.ts

import amqp, { type ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel, Options } from 'amqplib';

const EXCHANGES = [
  ['ingest.raw',        'topic'],
  ['ingest.valid',      'topic'],
  ['analysis.fanout',   'fanout'],
  ['analysis.ready',    'topic'],
  ['analysis.complete', 'topic'],
  ['alerts.trigger',    'topic'],
  ['push.deliver',      'topic'],
  ['dlq.quarantine',    'fanout'],
  ['model.events',      'topic'],
  ['dissipate.deletion', 'topic'],
  ['analysis.deep',     'topic'],
  ['campaigns',         'topic'],
] as const;

const DLQ_EXCHANGE = 'dlq.quarantine';
const dlqArgs = (queue: string): Options.AssertQueue['arguments'] => ({
  'x-dead-letter-exchange':    DLQ_EXCHANGE,
  'x-dead-letter-routing-key': `${queue}.dead`,
  'x-message-ttl':             86_400_000,
  'x-delivery-limit':          3,
  'x-queue-type':              'quorum',
});

const QUEUES: Array<{
  name: string;
  args?: Options.AssertQueue['arguments'];
}> = [
  // Ingestion pipeline
  { name: 'q.validate',          args: dlqArgs('q.validate') },
  { name: 'q.dedup',             args: dlqArgs('q.dedup') },
  { name: 'q.trust_score',       args: dlqArgs('q.trust_score') },
  { name: 'q.alert.push',        args: dlqArgs('q.alert.push') },
  { name: 'q.push.deliver',      args: dlqArgs('q.push.deliver') },

  // Quarantine sink
  { name: 'q.quarantine',        args: { 'x-queue-type': 'quorum' } },

  // Feature extraction (Python workers)
  { name: 'q.feature.graph',     args: dlqArgs('q.feature.graph') },
  { name: 'q.feature.temporal',  args: dlqArgs('q.feature.temporal') },
  { name: 'q.feature.cognitive', args: dlqArgs('q.feature.cognitive') },
  { name: 'q.feature.clip',      args: dlqArgs('q.feature.clip') },
  { name: 'q.feature.stego',     args: dlqArgs('q.feature.stego') },
  { name: 'q.feature.ml_score',  args: dlqArgs('q.feature.ml_score') },
  { name: 'q.feature.url',       args: dlqArgs('q.feature.url') },
  { name: 'q.feature.llm',       args: dlqArgs('q.feature.llm') },

  // Tier 2 deep analysis
  { name: 'q.deep_analysis',     args: dlqArgs('q.deep_analysis') },

  // Radar evaluation
  { name: 'q.radar.evaluate',    args: dlqArgs('q.radar.evaluate') },

  // Graph sync. Quorum queues do not support x-max-priority; consumer-side
  // ordering by event type is used instead.
  { name: 'q.graph.sync', args: dlqArgs('q.graph.sync') },
];

const E2E_BINDINGS = [
  // Exchange → exchange
  { source: 'ingest.valid', destination: 'analysis.fanout', pattern: '#' },
];

const Q_BINDINGS = [
  { queue: 'q.validate',         exchange: 'ingest.raw',       pattern: 'observation.raw' },
  { queue: 'q.dedup',            exchange: 'analysis.fanout',  pattern: '' },
  { queue: 'q.trust_score',      exchange: 'analysis.fanout',  pattern: '' },
  { queue: 'q.alert.push',       exchange: 'alerts.trigger',   pattern: 'alert.#' },
  { queue: 'q.radar.evaluate',   exchange: 'alerts.trigger',   pattern: 'alert.#' },
  { queue: 'q.push.deliver',     exchange: 'push.deliver',     pattern: '#' },
  { queue: 'q.quarantine',       exchange: 'dlq.quarantine',   pattern: '#' },
  { queue: 'q.deep_analysis',    exchange: 'analysis.deep',    pattern: '#' },

  { queue: 'q.feature.graph',     exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.temporal',  exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.cognitive', exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.clip',      exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.stego',     exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.ml_score',  exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.url',       exchange: 'analysis.ready', pattern: '#' },
  { queue: 'q.feature.llm',       exchange: 'analysis.ready', pattern: '#' },
];

async function setup(): Promise<void> {
  const url = process.env['RABBITMQ_URL'];
  if (!url) throw new Error('RABBITMQ_URL is required');

  console.log('[rmq-init] connecting to RabbitMQ');
  const conn = amqp.connect([url]);
  const channelWrapper: ChannelWrapper = conn.createChannel({
    setup: async (channel: ConfirmChannel) => {
      console.log(`[rmq-init] declaring ${EXCHANGES.length} exchanges`);
      for (const [name, type] of EXCHANGES) {
        await channel.assertExchange(name, type, { durable: true });
      }

      console.log(`[rmq-init] declaring ${QUEUES.length} queues`);
      for (const q of QUEUES) {
        await channel.assertQueue(q.name, { durable: true, arguments: q.args });
      }

      console.log(`[rmq-init] binding ${E2E_BINDINGS.length} exchange→exchange routes`);
      for (const b of E2E_BINDINGS) {
        await channel.bindExchange(b.destination, b.source, b.pattern);
      }

      console.log(`[rmq-init] binding ${Q_BINDINGS.length} queue routes`);
      for (const b of Q_BINDINGS) {
        await channel.bindQueue(b.queue, b.exchange, b.pattern);
      }
    },
  });

  await channelWrapper.waitForConnect();
  console.log('[rmq-init] topology declared');
  await channelWrapper.close();
  await conn.close();
}

setup().catch((err: unknown) => {
  console.error('[rmq-init] failed:', err);
  process.exit(1);
});
