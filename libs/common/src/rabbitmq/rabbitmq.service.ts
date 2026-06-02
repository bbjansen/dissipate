import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  BeforeApplicationShutdown,
} from '@nestjs/common';
import * as amqp from 'amqplib';

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy, BeforeApplicationShutdown {
  private readonly logger = new Logger(RabbitmqService.name);
  private channelModel: amqp.Connection | null = null;
  private publishChannel: amqp.Channel | null = null;
  private connectionState: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private isShuttingDown = false;
  private readonly drainTimeoutMs = 30_000;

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
    const url = process.env['RABBITMQ_URL'] ?? 'amqp://guest:guest@localhost:5672';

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
    const ok = this.publishChannel.publish(exchange, routingKey, content, {
      persistent: true,
      contentType: 'application/json',
    });
    if (!ok) await this.waitForDrain();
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
