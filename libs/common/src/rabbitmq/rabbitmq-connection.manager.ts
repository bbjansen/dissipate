import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import amqpManager, {
  type AmqpConnectionManager,
  type ChannelWrapper,
} from 'amqp-connection-manager';
import { RabbitmqUrlResolver } from './rabbitmq-url.resolver.js';

/**
 * Owns the long-lived AMQP connection (via `amqp-connection-manager`) and
 * the shared publish channel. Reconnect, heartbeats, and message
 * buffering are handled internally; downstream `RabbitmqPublisher` and
 * `RabbitmqConsumer` classes consume the connection and channel surfaces
 * exposed here.
 *
 * The publish ChannelWrapper is plain (non-confirm) — matches the
 * pre-split semantics of `RabbitmqService.publish()`. Topology is
 * declared exclusively by `TopologyModule` in `apps/analysis-pipeline`,
 * so no `addSetup` hook is registered here.
 */
@Injectable()
export class RabbitmqConnectionManager
  implements OnModuleInit, OnModuleDestroy, BeforeApplicationShutdown
{
  private readonly logger = new Logger(RabbitmqConnectionManager.name);
  private manager: AmqpConnectionManager | null = null;
  private channel: ChannelWrapper | null = null;
  private shuttingDown = false;

  constructor(private readonly urlResolver: RabbitmqUrlResolver) {}

  isConnected(): boolean {
    return this.manager?.isConnected() === true && this.channel !== null;
  }

  /**
   * Throws when the publish channel has not been initialised yet (caller
   * tried to publish before `onModuleInit` ran). Callers should not
   * branch on `null` — they should call this and forward the result.
   */
  getPublishChannel(): ChannelWrapper {
    if (!this.channel) {
      throw new Error('RabbitMQ publish channel not initialized');
    }
    return this.channel;
  }

  /**
   * Returns the connection manager so consumer-side helpers can mint
   * their own channels with custom prefetch / setup hooks.
   */
  getManager(): AmqpConnectionManager {
    if (!this.manager) {
      throw new Error('RabbitMQ connection not initialized');
    }
    return this.manager;
  }

  async onModuleInit(): Promise<void> {
    await this.connectWithRetry();
  }

  async onModuleDestroy(): Promise<void> {
    // Mark shutdown so reconnect handlers stop firing. Connection close
    // happens in beforeApplicationShutdown so consumer channels (which
    // close in their own onModuleDestroy) drain cleanly first.
    this.shuttingDown = true;
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.close();
  }

  /**
   * Open the connection with bounded retries. `amqp-connection-manager`
   * already retries forever in the background, but the initial
   * `connect()` may swallow errors silently if the broker is briefly
   * unreachable — so we wrap it in our own exponential-backoff loop for
   * fail-loud startup.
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
    const url = this.urlResolver.resolve();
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

    // `amqp-connection-manager` connect() resolves on first success or
    // initial timeout. We await the first successful TCP/AMQP handshake
    // so `onModuleInit` fails loudly when the broker is unreachable.
    await this.manager.connect({ timeout: 10_000 });

    this.channel = this.manager.createChannel({
      name: 'rabbitmq-service.publish',
      confirm: false,
      json: false,
    });

    this.channel.on('error', (err) => this.logger.error(`Publish channel error: ${err.message}`));
    this.channel.on('close', () => {
      // ChannelWrapper auto-reconnects underlying channel; we just log.
      if (!this.shuttingDown) {
        this.logger.warn('Publish channel closed — will reconnect');
      }
    });

    // Wait for the underlying channel to be ready before returning so
    // callers can publish immediately after `onModuleInit()`.
    await this.channel.waitForConnect();
  }

  private async close(): Promise<void> {
    try {
      await this.channel?.close();
      await this.manager?.close();
      this.logger.log('RabbitMQ connection closed');
    } catch (err) {
      this.logger.error(`Error closing RabbitMQ: ${(err as Error).message}`);
    }
  }
}
