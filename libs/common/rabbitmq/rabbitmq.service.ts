import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  BeforeApplicationShutdown,
} from '@nestjs/common';
import * as amqp from 'amqplib';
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
  // 64 hex chars = 32-byte key; everything else is treated as raw bytes.
  if (/^[0-9a-fA-F]{2,}$/.test(value) && value.length % 2 === 0) {
    return Buffer.from(value, 'hex');
  }
  return Buffer.from(value, 'utf-8');
}

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy, BeforeApplicationShutdown {
  private readonly logger = new Logger(RabbitmqService.name);
  private channelModel: amqp.Connection | null = null;
  private publishChannel: amqp.Channel | null = null;
  private connectionState: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private isShuttingDown = false;
  private readonly drainTimeoutMs = 30_000;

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
        'MQ_SIGNING_REQUIRED=true but MQ_SIGNING_KEY is empty — publishes will fail.',
      );
    }
  }

  isConnected(): boolean {
    return this.connectionState === 'connected' && this.publishChannel !== null;
  }

  async onModuleInit(): Promise<void> {
    await this.connectWithRetry();
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.close();
  }

  private async connectWithRetry(maxRetries = 10): Promise<void> {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.connect();
        return;
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(
          `RabbitMQ connection attempt ${attempt}/${maxRetries} failed: ${lastError.message}`,
        );
        await new Promise<void>((r) => setTimeout(r, Math.min(attempt * 1000, 10_000)));
      }
    }
    throw lastError;
  }

  private async connect(): Promise<void> {
    this.connectionState = 'connecting';
    const url = resolveRabbitmqUrl();

    this.channelModel = await amqp.connect(url);
    this.publishChannel = await this.channelModel.createChannel();
    this.connectionState = 'connected';

    this.publishChannel!.on('error', (err: Error) => {
      this.logger.error(`Publish channel error: ${err.message}`);
    });
    this.publishChannel!.on('close', () => {
      this.publishChannel = null;
      if (!this.isShuttingDown && this.channelModel) {
        setTimeout(() => void this.recoverPublishChannel(), 5_000);
      }
    });

    this.channelModel.on('error', (err: Error) => {
      this.logger.error(`RabbitMQ connection error: ${err.message}`);
      this.connectionState = 'disconnected';
    });
    this.channelModel.on('close', () => {
      if (!this.isShuttingDown) {
        this.connectionState = 'disconnected';
        setTimeout(
          () =>
            void this.connectWithRetry().catch((e: Error) =>
              this.logger.error(`Reconnect failed: ${e.message}`),
            ),
          5_000,
        );
      }
    });

    this.logger.log('Connected to RabbitMQ');
  }

  private async recoverPublishChannel(): Promise<void> {
    if (this.isShuttingDown || !this.channelModel) return;
    try {
      this.publishChannel = await this.channelModel.createChannel();
      this.publishChannel!.on('error', (err: Error) =>
        this.logger.error(`Publish channel error: ${err.message}`),
      );
      this.publishChannel!.on('close', () => {
        this.publishChannel = null;
        if (!this.isShuttingDown && this.channelModel) {
          setTimeout(() => void this.recoverPublishChannel(), 5_000);
        }
      });
      this.logger.log('Publish channel recovered');
    } catch (err) {
      this.logger.error(`Failed to recover publish channel: ${(err as Error).message}`);
      if (!this.isShuttingDown) setTimeout(() => void this.recoverPublishChannel(), 5_000);
    }
  }

  async publishToExchange(exchange: string, routingKey: string, message: unknown): Promise<void> {
    if (this.connectionState !== 'connected' || !this.publishChannel) {
      throw new Error(`RabbitMQ not connected (state: ${this.connectionState})`);
    }
    const content = Buffer.from(JSON.stringify(message));
    const headers = this.buildSigningHeaders(content);
    const ok = this.publishChannel.publish(exchange, routingKey, content, {
      persistent: true,
      contentType: 'application/json',
      ...(headers ? { headers } : {}),
    });
    if (!ok) await this.waitForDrain();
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
          'MQ_SIGNING_REQUIRED=true but MQ_SIGNING_KEY is missing — refusing to publish unsigned message',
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
      'x-nonce':     nonce,
    };
    if (this.signingKeyId) {
      headers['x-key-id'] = this.signingKeyId;
    }
    return headers;
  }

  private waitForDrain(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.publishChannel) {
        reject(new Error('Channel closed'));
        return;
      }
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error(`Drain timeout after ${this.drainTimeoutMs}ms`));
      }, this.drainTimeoutMs);
      const onDrain = (): void => {
        cleanup();
        resolve();
      };
      const onClose = (): void => {
        cleanup();
        reject(new Error('Channel closed during drain'));
      };
      const cleanup = (): void => {
        clearTimeout(timeout);
        this.publishChannel?.removeListener('drain', onDrain);
        this.publishChannel?.removeListener('close', onClose);
      };
      this.publishChannel.once('drain', onDrain);
      this.publishChannel.once('close', onClose);
    });
  }

  async createConsumerChannel(): Promise<amqp.Channel> {
    if (!this.channelModel) throw new Error('RabbitMQ connection not initialized');
    return this.channelModel.createChannel();
  }

  async assertExchange(
    exchange: string,
    type: 'topic' | 'fanout' | 'direct' | 'headers',
    options: amqp.Options.AssertExchange = { durable: true },
  ): Promise<void> {
    if (!this.publishChannel) throw new Error('Channel not initialized');
    await this.publishChannel.assertExchange(exchange, type, options);
  }

  async assertQueue(
    queue: string,
    options: amqp.Options.AssertQueue = { durable: true },
  ): Promise<void> {
    if (!this.publishChannel) throw new Error('Channel not initialized');
    await this.publishChannel.assertQueue(queue, options);
  }

  async bindQueue(queue: string, exchange: string, routingKey: string): Promise<void> {
    if (!this.publishChannel) throw new Error('Channel not initialized');
    await this.publishChannel.bindQueue(queue, exchange, routingKey);
  }

  async bindExchange(destination: string, source: string, routingKey: string): Promise<void> {
    if (!this.publishChannel) throw new Error('Channel not initialized');
    await this.publishChannel.bindExchange(destination, source, routingKey);
  }

  private async close(): Promise<void> {
    try {
      await this.publishChannel?.close();
      await this.channelModel?.close();
      this.logger.log('RabbitMQ connection closed');
    } catch (err) {
      this.logger.error(`Error closing RabbitMQ: ${(err as Error).message}`);
    }
  }
}
