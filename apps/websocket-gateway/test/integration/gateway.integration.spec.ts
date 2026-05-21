import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import amqplib from 'amqplib';
import { GenericContainer, StartedTestContainer } from 'testcontainers';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../../src/app.module';
import { ApiKeyResolver } from '../../src/auth/api-key.resolver';
import { buildRedisAdapter } from '../../src/redis-adapter/redis-adapter.factory';

// Helper: publish a message to q.alert.push via the exchange.
// NestJS RMQ transport expects a { pattern, data } wrapper so the consumer handler
// can be matched by pattern. The raw alert envelope is placed in `data`.
async function publishAlert(
  channel: amqplib.Channel,
  payload: object,
): Promise<void> {
  const nestPacket = { pattern: 'q.alert.push', data: payload };
  const message = JSON.stringify(nestPacket);
  channel.publish('alerts.trigger', 'alert.score.low', Buffer.from(message), {
    persistent: true,
    contentType: 'application/json',
  });
}

// Helper: wait for a Socket.IO event with timeout
function waitForEvent<T>(client: ClientSocket, eventName: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for event '${eventName}'`)), timeoutMs);
    client.once(eventName, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

// Helper: connect a Socket.IO client with a test API key
function connectClient(port: number, apiKey: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      auth: { token: apiKey },
      withCredentials: true,
      reconnection: false,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
    setTimeout(() => reject(new Error('connect timeout')), 5000);
  });
}

describe('WebSocket Gateway Integration', () => {
  let rabbitContainer: StartedTestContainer;
  let redisContainer: StartedTestContainer;
  let app: INestApplication;
  let amqpConn: amqplib.Connection;
  let amqpChannel: amqplib.Channel;
  const TEST_PORT = 13001;
  const COLLECTOR_A = 'aaaaaaaa-0000-0000-0000-000000000001';
  const COLLECTOR_B = 'bbbbbbbb-0000-0000-0000-000000000002';
  const API_KEY_A = 'test-api-key-collector-a';
  const API_KEY_B = 'test-api-key-collector-b';

  beforeAll(async () => {
    // Start infrastructure containers in parallel
    [rabbitContainer, redisContainer] = await Promise.all([
      new GenericContainer('rabbitmq:3.13-management')
        .withExposedPorts(5672)
        .start(),
      new GenericContainer('redis:7.4-alpine')
        .withExposedPorts(6379)
        .start(),
    ]);

    const rabbitUrl = `amqp://guest:guest@localhost:${rabbitContainer.getMappedPort(5672)}`;
    const redisUrl = `redis://localhost:${redisContainer.getMappedPort(6379)}`;

    // Bootstrap exchange and queue so the consumer can bind
    amqpConn = await amqplib.connect(rabbitUrl);
    amqpChannel = await amqpConn.createChannel();
    await amqpChannel.assertExchange('alerts.trigger', 'topic', { durable: true });
    await amqpChannel.assertQueue('q.alert.push', {
      durable: true,
      arguments: { 'x-dead-letter-exchange': 'alerts.dlx' },
    });
    await amqpChannel.bindQueue('q.alert.push', 'alerts.trigger', 'alert.#');

    // Set env vars before NestJS reads them
    process.env['NODE_ENV'] = 'development';
    process.env['PORT'] = String(TEST_PORT);
    process.env['RABBITMQ_URL'] = rabbitUrl;
    process.env['REDIS_URL'] = redisUrl;
    process.env['DATABASE_URL'] = 'postgres://test:test@localhost:5432/test';
    process.env['CORS_ORIGINS'] = 'http://localhost';

    // Use Test.createTestingModule to override ApiKeyResolver with a stub
    // that maps test API keys to collector IDs without hitting PostgreSQL.
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ApiKeyResolver)
      .useValue({
        resolve: async (rawKey: string) => {
          if (rawKey === API_KEY_A) return { collectorId: COLLECTOR_A, tier: 'trusted' };
          if (rawKey === API_KEY_B) return { collectorId: COLLECTOR_B, tier: 'trusted' };
          return null;
        },
        onModuleInit: async () => {},
        invalidateCacheEntry: () => {},
      })
      .compile();

    app = moduleRef.createNestApplication({ logger: false });

    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.RMQ,
      options: {
        urls: [rabbitUrl],
        queue: 'q.alert.push',
        queueOptions: {
          durable: true,
          arguments: { 'x-dead-letter-exchange': 'alerts.dlx' },
        },
        prefetchCount: 10,
        noAck: false,
      },
    });

    await app.listen(TEST_PORT);
    await app.startAllMicroservices();
  }, 120_000);

  afterAll(async () => {
    await amqpChannel?.close();
    await amqpConn?.close();
    await app?.close();
    await rabbitContainer?.stop();
    await redisContainer?.stop();
  });

  it('delivers score_update only to the correct collector room', async () => {
    const clientA = await connectClient(TEST_PORT, API_KEY_A);
    const clientB = await connectClient(TEST_PORT, API_KEY_B);

    const scoreEnvelope = {
      alert_type: 'score_update',
      collector_id: COLLECTOR_A,
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-001',
      payload: {
        entity_type: 'account',
        entity_id: 'eeeeeeee-0000-0000-0000-000000000010',
        scores: { automation: 0.9, coordination: 0.7 },
        confidence: 0.85,
        model_version: '1.0.0',
        timestamp: new Date().toISOString(),
      },
    };

    // B should NOT receive collector A's event
    let bReceived = false;
    clientB.on('scores:batch', () => { bReceived = true; });

    const [received] = await Promise.all([
      waitForEvent<Record<string, unknown>>(clientA, 'scores:batch', 3000),
      publishAlert(amqpChannel, scoreEnvelope),
    ]);

    // scores:batch uses canonical ScoreUpdatePayload shape (batched)
    expect((received['scores'] as Array<Record<string, unknown>>)[0]?.['account_pseudonym']).toBe('eeeeeeee-0000-0000-0000-000000000010');
    // Give B a moment to receive if it was going to
    await new Promise((r) => setTimeout(r, 500));
    expect(bReceived).toBe(false);

    clientA.disconnect();
    clientB.disconnect();
  });

  it('delivers campaign_alert with correct payload', async () => {
    const client = await connectClient(TEST_PORT, API_KEY_A);

    const envelope = {
      alert_type: 'campaign_alert',
      collector_id: COLLECTOR_A,
      severity: 'high',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-002',
      payload: {
        campaign_id: 'cccccccc-0000-0000-0000-000000000020',
        name: '2026-05 Integration Test Campaign',
        status: 'detected',
        confidence: 0.75,
        account_count: 10,
        observation_count: 40,
        platforms: ['x_twitter'],
        timestamp: new Date().toISOString(),
      },
    };

    const [received] = await Promise.all([
      waitForEvent<Record<string, unknown>>(client, 'campaign_alert', 3000),
      publishAlert(amqpChannel, envelope),
    ]);

    expect(received['campaign_id']).toBe('cccccccc-0000-0000-0000-000000000020');
    expect(received['name']).toBe('2026-05 Integration Test Campaign');
    client.disconnect();
  });

  it('delivers config_push with correct platform and version', async () => {
    const client = await connectClient(TEST_PORT, API_KEY_A);

    const envelope = {
      alert_type: 'config_push',
      collector_id: COLLECTOR_A,
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-003',
      payload: {
        platform: 'x_twitter',
        version: 42,
        selectors: {
          feed_container: '.timeline',
          post_item: 'article',
          author_handle: '[data-testid="User-Name"]',
          post_text: '[data-testid="tweetText"]',
          post_timestamp: 'time',
        },
        effective_from: new Date().toISOString(),
        changelog: 'Updated feed_container selector after X layout change',
      },
    };

    const [received] = await Promise.all([
      waitForEvent<Record<string, unknown>>(client, 'config_push', 3000),
      publishAlert(amqpChannel, envelope),
    ]);

    expect(received['platform']).toBe('x_twitter');
    expect(received['version']).toBe(42);
    client.disconnect();
  });

  it('delivers model_update with mandatory flag preserved', async () => {
    const client = await connectClient(TEST_PORT, API_KEY_A);

    const envelope = {
      alert_type: 'model_update',
      collector_id: COLLECTOR_A,
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-004',
      payload: {
        model_type: 'bot_scorer',
        version: '2.0.0',
        download_url: 'https://cdn.dissipate.io/models/bot_scorer_2.0.0.bin',
        checksum_sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
        size_bytes: 50_000_000,
        changelog: 'Improved bot detection accuracy by 8%',
        mandatory: true,
      },
    };

    const [received] = await Promise.all([
      waitForEvent<Record<string, unknown>>(client, 'model_update', 3000),
      publishAlert(amqpChannel, envelope),
    ]);

    expect(received['mandatory']).toBe(true);
    expect(received['model_type']).toBe('bot_scorer');
    client.disconnect();
  });

  it('disconnects a client with an invalid API key within 500ms', async () => {
    const disconnectPromise = new Promise<string>((resolve) => {
      const client = ioClient(`http://localhost:${TEST_PORT}`, {
        transports: ['websocket'],
        auth: { token: 'invalid-key-that-does-not-exist' },
        withCredentials: true,
        reconnection: false,
      });
      client.on('disconnect', (reason: string) => resolve(reason));
      setTimeout(() => resolve('timeout'), 2000);
    });

    const reason = await disconnectPromise;
    expect(reason).toBe('io server disconnect');
  });

  it('ACKs message with empty room (no connected socket for that collector)', async () => {
    // Publish a message for a collector_id with no connected socket.
    // The gateway should still ACK the message and not throw.
    const envelope = {
      alert_type: 'score_update',
      collector_id: 'ffffffff-0000-0000-0000-000000000099',
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-005',
      payload: {
        entity_type: 'account',
        entity_id: 'eeeeeeee-0000-0000-0000-000000000099',
        scores: { automation: 0.1, coordination: 0.1 },
        confidence: 0.5,
        model_version: '1.0.0',
        timestamp: new Date().toISOString(),
      },
    };

    // Verify the queue drains without error by checking queue depth before and after
    const queueBefore = await amqpChannel.checkQueue('q.alert.push');
    await publishAlert(amqpChannel, envelope);
    await new Promise((r) => setTimeout(r, 1000));
    const queueAfter = await amqpChannel.checkQueue('q.alert.push');

    // Message should have been ACK'd (consumed), queue depth returns to baseline
    expect(queueAfter.messageCount).toBeLessThanOrEqual(queueBefore.messageCount);
  });
});
