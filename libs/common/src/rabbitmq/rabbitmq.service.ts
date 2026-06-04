/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import amqpManager, {
  type AmqpConnectionManager,
  type ChannelWrapper,
} from 'amqp-connection-manager';
import { createHash, createHmac, randomBytes } from 'crypto';

/**
 * Per-service AMQP URL resolver matching the Python ``shared.config``
 * helper.  Workers verify HMAC signatures over the message body and
 * reject anything that doesn't carry valid ``x-signature`` + matching
 * ``x-timestamp`` headers; the publisher must therefore sign before
 * calling ``publish``.
 *
 * Resolution order:
 *   1. ``RABBITMQ_API_URL``                           (fully formed URL)
 *   2. ``RABBITMQ_API_USER`` + ``RABBITMQ_API_PASSWORD`` (combined with
 *      shared host/port/vhost env vars)
 *   3. ``RABBITMQ_URL``                               (legacy admin)
 *   4. local default                                  (dev only)
 */
function resolveRabbitmqUrl(): string {
  const url = process.env['RABBITMQ_API_URL'];
  if (url) return url;
  const user = process.env['RABBITMQ_API_USER'];
  const pass = process.env['RABBITMQ_API_PASSWORD'];
  if (user && pass) {
    const host = process.env['RABBITMQ_HOST'] ?? 'rabbitmq';
    const port = process.env['RABBITMQ_PORT'] ?? '5672';
    const vhost = process.env['RABBITMQ_VHOST'] ?? 'dissipate';
    return (
      `amqp://${encodeURIComponent(user)}:${encodeURIComponent(pass)}` +
      `@${host}:${port}/${encodeURIComponent(vhost)}`
    );
  }
  return process.env['RABBITMQ_URL'] ?? 'amqp://guest:guest@localhost:5672';
}

/**
 * Decode an HMAC key from hex; fall back to UTF-8 bytes for short dev
 * keys.  Production keys are 32 bytes (64 hex chars).
 */
function loadHmacKey(value: string): Buffer {
  if (/^[0-9a-fA-F]{2,}$/.test(value) && value.length % 2 === 0) {
    return Buffer.from(value, 'hex');
  }
  return Buffer.from(value, 'utf-8');
}

export type ExchangeType = 'topic' | 'fanout' | 'direct' | 'headers';

/**
 * RabbitMQ service backed by ``amqp-connection-manager`` (auto-reconnect,
 * keepalive heartbeats, message buffering).  Single shared connection;
 * one ``ChannelWrapper`` for publishing; raw consumer channels are
 * minted on demand via :meth:`createChannel` so callers retain full
 * control over prefetch / consume / ack / nack semantics.
 *
 * Topology is declared exclusively by ``TopologyModule`` in
 * ``apps/analysis-pipeline`` (single source of truth) — no JSON
 * definition files are loaded by the broker.
 */
@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy, BeforeApplicationShutdown {
  private readonly logger = new Logger(RabbitmqService.name);
  private manager: AmqpConnectionManager | null = null;
  private publishChannel: ChannelWrapper | null = null;
  private isShuttingDown = false;

  /** HMAC key bytes (loaded once at construction; null when disabled). */
  private readonly signingKey: Buffer | null;
  /** Short identifier for the signing key (used in audit logs). */
  private readonly signingKeyId: string;
  /** When true, publishes WITHOUT a signing key throw rather than silently. */
  private readonly signingRequired: boolean;

  constructor() {
    const raw = process.env['MQ_SIGNING_KEY']?.trim();
    this.signingKey = raw ? loadHmacKey(raw) : null;
    const requiredEnv = (process.env['MQ_SIGNING_REQUIRED'] ?? 'true').toLowerCase();
    this.signingRequired = !['0', 'false', 'no', 'off'].includes(requiredEnv);
    this.signingKeyId = this.signingKey
      ? createHash('sha256').update(this.signingKey).digest('hex').slice(0, 8)
      : '';

    if (this.signingRequired && !this.signingKey) {
      this.logger.warn(
        'MQ_SIGNING_REQUIRED=true but MQ_SIGNING_KEY is empty — publishes will fail.'
      );
    }
  }

  isConnected(): boolean {
    return this.manager?.isConnected() === true && this.publishChannel !== null;
  }

  async onModuleInit(): Promise<void> {
    await this.connectWithRetry();
  }

  async onModuleDestroy(): Promise<void> {
    // Mark shutdown so reconnect handlers stop firing.  Connection close
    // happens in beforeApplicationShutdown so consumer channels (which
    // close in their own onModuleDestroy) drain cleanly first.
    this.isShuttingDown = true;
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.close();
  }

  /**
   * Open the connection with bounded retries.  ``amqp-connection-manager``
   * already retries forever in the background, but the initial connect()
   * call may swallow errors silently if the broker is briefly unreachable —
   * so we wrap it in our own exponential-backoff loop for fail-loud startup.
   */
  private async connectWithRetry(maxRetries = 10): Promise<void> {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.connect();
        return;
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(
          `RabbitMQ connection attempt ${attempt}/${maxRetries} failed: ${lastError.message}`
        );
        await new Promise<void>((r) => setTimeout(r, Math.min(attempt * 1000, 10_000)));
      }
    }
    throw lastError;
  }

  private async connect(): Promise<void> {
    const url = resolveRabbitmqUrl();
    this.manager = amqpManager.connect([url], {
      heartbeatIntervalInSeconds: 30,
      reconnectTimeInSeconds: 5,
    });

    this.manager.on('connect', () => this.logger.log('Connected to RabbitMQ'));
    this.manager.on('disconnect', ({ err }) =>
      this.logger.warn(`RabbitMQ disconnected: ${err?.message ?? 'unknown'}`)
    );
    this.manager.on('connectFailed', ({ err }) =>
      this.logger.warn(`RabbitMQ connect failed: ${err.message}`)
    );

    // ``amqp-connection-manager`` connect() resolves on first success or
    // initial timeout.  We await the first successful TCP/AMQP handshake
    // so onModuleInit fails loudly when the broker is unreachable.
    await this.manager.connect({ timeout: 10_000 });

    // Publish ChannelWrapper.  This wraps an amqplib Channel that is
    // re-created on every reconnect; ``addSetup`` re-runs setup logic
    // after each reconnect (currently none — topology is declared by
    // TopologyModule).  Plain (non-confirm) channel matches the previous
    // semantics of the raw publish() path.
    this.publishChannel = this.manager.createChannel({
      name: 'rabbitmq-service.publish',
      confirm: false,
      json: false,
    });

    this.publishChannel.on('error', (err) =>
      this.logger.error(`Publish channel error: ${err.message}`)
    );
    this.publishChannel.on('close', () => {
      // ChannelWrapper auto-reconnects underlying channel; we just log.
      if (!this.isShuttingDown) {
        this.logger.warn('Publish channel closed — will reconnect');
      }
    });

    // Wait for the underlying channel to be ready before returning so
    // callers can publish immediately after onModuleInit().
    await this.publishChannel.waitForConnect();
  }

  /**
   * Build the ``x-signature``/``x-timestamp``/``x-nonce`` headers that
   * downstream Python workers verify in
   * ``services/worker-shared/signing.py``.  Returns ``null`` when
   * signing is disabled so we can omit the header bag entirely.
   *
   * Signed payload format must match the Python helper exactly:
   *   ``HMAC_SHA256(key, timestamp || "\n" || nonce || "\n" || body)``
   */
  private buildSigningHeaders(body: Buffer): Record<string, string> | null {
    if (this.signingKey === null) {
      if (this.signingRequired) {
        throw new Error(
          'MQ_SIGNING_REQUIRED=true but MQ_SIGNING_KEY is missing — refusing to publish unsigned message'
        );
      }
      return null;
    }
    // RFC3339 UTC, second resolution.  Matches Python _now_iso().
    const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const nonce = randomBytes(16).toString('hex');
    const mac = createHmac('sha256', this.signingKey);
    mac.update(timestamp, 'ascii');
    mac.update('\n');
    mac.update(nonce, 'ascii');
    mac.update('\n');
    mac.update(body);
    const signature = mac.digest('hex');
    const headers: Record<string, string> = {
      'x-signature': signature,
      'x-timestamp': timestamp,
      'x-nonce': nonce,
    };
    if (this.signingKeyId) {
      headers['x-key-id'] = this.signingKeyId;
    }
    return headers;
  }

  /**
   * Publish a JSON payload to an exchange.  Adds HMAC signing headers,
   * blocks on broker back-pressure via the underlying drain handling
   * inside ``ChannelWrapper``.
   */
  async publish(
    exchange: string,
    routingKey: string,
    payload: unknown,
    options: amqp.Options.Publish = {}
  ): Promise<void> {
    if (!this.publishChannel) {
      throw new Error('RabbitMQ publish channel not initialized');
    }
    const content = Buffer.from(JSON.stringify(payload));
    const signingHeaders = this.buildSigningHeaders(content);
    const mergedHeaders = {
      ...(options.headers ?? {}),
      ...(signingHeaders ?? {}),
    };
    await this.publishChannel.publish(exchange, routingKey, content, {
      persistent: true,
      contentType: 'application/json',
      ...options,
      headers: mergedHeaders,
    });
  }

  /**
   * Backward-compat alias for the legacy publish entry point.  Existing
   * callers in ``apps/api`` and ``apps/analysis-pipeline`` invoke this
   * name; new code should prefer :meth:`publish`.
   */
  async publishToExchange(exchange: string, routingKey: string, message: unknown): Promise<void> {
    await this.publish(exchange, routingKey, message);
  }

  /**
   * Subscribe to a queue.  Setup is replayed automatically on reconnect
   * by ``amqp-connection-manager``, so callers do not need to re-register
   * the consumer after a broker bounce.  Each call creates an isolated
   * ChannelWrapper so prefetch / cancellation are per-consumer.
   */
  async consume(
    queue: string,
    handler: (msg: amqp.ConsumeMessage) => Promise<void> | void,
    options: amqp.Options.Consume & { prefetch?: number } = {}
  ): Promise<ChannelWrapper> {
    if (!this.manager) {
      throw new Error('RabbitMQ connection not initialized');
    }
    const { prefetch, ...consumeOpts } = options;
    const wrapper = this.manager.createChannel({
      name: `rabbitmq-service.consume.${queue}`,
      confirm: false,
      setup: async (ch: amqp.Channel | amqp.ConfirmChannel) => {
        if (prefetch !== undefined) {
          await ch.prefetch(prefetch);
        }
      },
    });
    await wrapper.waitForConnect();
    await wrapper.consume(
      queue,
      (msg) => {
        if (msg) void handler(msg);
      },
      consumeOpts
    );
    return wrapper;
  }

  /**
   * Mint a raw amqplib ``Channel`` for callers that need direct control
   * (prefetch / consume / ack / nack).  The channel lives on the
   * currently-connected amqplib ``Connection``; if the broker reconnects,
   * existing channels are closed and callers must recreate them.
   *
   * Returned to maintain backward compatibility with consumers in
   * ``apps/analysis-pipeline`` that manage their own consume loop.
   */
  async createChannel(): Promise<amqp.Channel> {
    const connection = this.manager?.connection;
    if (!connection) {
      throw new Error('RabbitMQ connection not initialized or currently disconnected');
    }
    return connection.createChannel();
  }

  /**
   * Backward-compat alias.  ``createConsumerChannel`` was the original
   * method name; keep it so existing workers compile unchanged.
   */
  async createConsumerChannel(): Promise<amqp.Channel> {
    return this.createChannel();
  }

  async assertExchange(
    exchange: string,
    type: ExchangeType,
    options: amqp.Options.AssertExchange = { durable: true }
  ): Promise<void> {
    if (!this.publishChannel) throw new Error('Publish channel not initialized');
    await this.publishChannel.assertExchange(exchange, type, options);
  }

  async assertQueue(
    queue: string,
    options: amqp.Options.AssertQueue = { durable: true }
  ): Promise<void> {
    if (!this.publishChannel) throw new Error('Publish channel not initialized');
    await this.publishChannel.assertQueue(queue, options);
  }

  async bindQueue(queue: string, exchange: string, routingKey: string): Promise<void> {
    if (!this.publishChannel) throw new Error('Publish channel not initialized');
    await this.publishChannel.bindQueue(queue, exchange, routingKey);
  }

  async bindExchange(destination: string, source: string, routingKey: string): Promise<void> {
    if (!this.publishChannel) throw new Error('Publish channel not initialized');
    await this.publishChannel.bindExchange(destination, source, routingKey);
  }

  private async close(): Promise<void> {
    try {
      await this.publishChannel?.close();
      await this.manager?.close();
      this.logger.log('RabbitMQ connection closed');
    } catch (err) {
      this.logger.error(`Error closing RabbitMQ: ${(err as Error).message}`);
    }
  }
}
