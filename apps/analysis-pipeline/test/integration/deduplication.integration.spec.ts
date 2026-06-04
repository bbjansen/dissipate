import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import * as amqplib from 'amqplib';
import { RabbitmqConnectionManager } from '@dissipate/common/rabbitmq/rabbitmq-connection.manager';
import { RabbitmqConsumer } from '@dissipate/common/rabbitmq/rabbitmq.consumer';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { RabbitmqUrlResolver } from '@dissipate/common/rabbitmq/rabbitmq-url.resolver';
import { RabbitmqSigningKeyLoader } from '@dissipate/common/rabbitmq/rabbitmq-signing-key.loader';
import { MessageSigner } from '@dissipate/common/rabbitmq/message.signer';
import { DeduplicationWorker } from '../../src/deduplication/deduplication.worker';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../../src/topology/topology.module';
import { ObservationPayload } from '../../src/common/observation-payload.interface';

class InMemoryDedupRepo {
  observations = new Map<string, { collector_count: number }>();
  events: Array<{ observation_id: string; deduplicated: boolean }> = [];

  async upsertObservation(payload: ObservationPayload) {
    const key = `${payload.platform}:${payload.platform_post_id}`;
    const existing = this.observations.get(key);
    if (existing) {
      existing.collector_count++;
      return { isNew: false };
    }
    this.observations.set(key, { collector_count: 1 });
    return { isNew: true };
  }

  async insertEvent(event: { observation_id: string; event_type: string; deduplicated: boolean }) {
    this.events.push({ observation_id: event.observation_id, deduplicated: event.deduplicated });
  }

  async insertOutboxEntry(_: unknown) {}
}

function makePayload(id: string): ObservationPayload {
  return {
    observation_id: id,
    platform: 'x_twitter',
    platform_post_id: 'post-shared-123',
    platform_author_id: 'author-1',
    collector_id: 'collector-1',
    collector_trust_score: 0.7,
    tier: 'tier2',
    observed_at: '2026-05-17T10:00:00Z',
    obs_type: 'post',
    text_hash: 'abc',
    text_length: 100,
    text_excerpt: 'hello',
    language: 'en',
    likes: 0,
    reposts: 0,
    replies: 0,
    quotes: 0,
    views: 0,
    hashtags: [],
    urls: [],
    cascade_depth: 0,
    cascade_root_id: null,
    reply_to_id: null,
    media_count: 0,
    has_url: false,
    has_media: false,
    phash: null,
    dhash: null,
    stego_flag: false,
    stego_score: null,
    account_creation_date: null,
    followers: 100,
    following: 50,
    posting_regularity: null,
  };
}

describe('DeduplicationWorker integration', () => {
  let rabbitMqContainer: StartedTestContainer;
  let rawConnection: amqplib.Connection;
  let rawChannel: amqplib.Channel;
  let connection: RabbitmqConnectionManager;
  let publisher: RabbitmqPublisher;
  let consumer: RabbitmqConsumer;
  let repo: InMemoryDedupRepo;
  let worker: DeduplicationWorker;

  const receivedOnAnalysisReady: unknown[] = [];

  beforeAll(async () => {
    rabbitMqContainer = await new GenericContainer('rabbitmq:4.0-management')
      .withExposedPorts(5672)
      .withWaitStrategy(Wait.forLogMessage('Server startup complete'))
      .start();

    const rabbitUrl = `amqp://guest:guest@${rabbitMqContainer.getHost()}:${rabbitMqContainer.getMappedPort(5672)}`;
    process.env['RABBITMQ_URL'] = rabbitUrl;

    connection = new RabbitmqConnectionManager(new RabbitmqUrlResolver());
    await connection.onModuleInit();
    publisher = new RabbitmqPublisher(
      connection,
      new MessageSigner(new RabbitmqSigningKeyLoader())
    );
    consumer = new RabbitmqConsumer(connection);

    // Declare topology
    await publisher.assertExchange(EXCHANGE_NAMES.ANALYSIS_FANOUT, 'fanout', { durable: false });
    await publisher.assertExchange(EXCHANGE_NAMES.ANALYSIS_READY, 'topic', { durable: false });
    await publisher.assertQueue(QUEUE_NAMES.DEDUP, { durable: false });
    await publisher.bindQueue(QUEUE_NAMES.DEDUP, EXCHANGE_NAMES.ANALYSIS_FANOUT, '');

    repo = new InMemoryDedupRepo();
    worker = new DeduplicationWorker(repo, consumer);

    // Capture messages published to analysis.ready via raw amqplib
    rawConnection = await amqplib.connect(rabbitUrl);
    rawChannel = await rawConnection.createChannel();
    await rawChannel.assertExchange(EXCHANGE_NAMES.ANALYSIS_READY, 'topic', { durable: false });
    await rawChannel.assertQueue('test.analysis.ready.capture', { durable: false });
    await rawChannel.bindQueue('test.analysis.ready.capture', EXCHANGE_NAMES.ANALYSIS_READY, '#');
    rawChannel.consume('test.analysis.ready.capture', (msg) => {
      if (msg) {
        receivedOnAnalysisReady.push(JSON.parse(msg.content.toString()));
        rawChannel.ack(msg);
      }
    });
  }, 60_000);

  afterAll(async () => {
    await rawChannel?.close();
    await rawConnection?.close();
    await connection?.beforeApplicationShutdown();
    await rabbitMqContainer?.stop();
  });

  it('publishes exactly one ObservationCreatedEvent when two identical observations arrive', async () => {
    const payload1 = makePayload('obs-1');
    const payload2 = makePayload('obs-2');

    await worker.handleDedup(payload1);
    await worker.handleDedup(payload2);

    await new Promise((r) => setTimeout(r, 500));

    expect(receivedOnAnalysisReady).toHaveLength(1);
    expect(receivedOnAnalysisReady[0]).toMatchObject({
      platform_post_id: payload1.platform_post_id,
    });
  });

  it('records two event rows total (one per submission)', () => {
    expect(repo.events).toHaveLength(2);
    expect(repo.events[0].deduplicated).toBe(false);
    expect(repo.events[1].deduplicated).toBe(true);
  });
}, 120_000);
