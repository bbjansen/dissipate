import { Injectable } from '@nestjs/common';
import * as amqp from 'amqplib';
import { type ChannelWrapper } from 'amqp-connection-manager';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager.js';

/**
 * Public consume-side API. Each call to {@link consume} creates an
 * isolated `ChannelWrapper` so prefetch / cancellation are per-consumer;
 * {@link createChannel} mints a raw amqplib `Channel` for callers that
 * need direct ack / nack control (used by `apps/analysis-pipeline`
 * workers that manage their own consume loop).
 */
@Injectable()
export class RabbitmqConsumer {
  constructor(private readonly connection: RabbitmqConnectionManager) {}

  /**
   * Subscribe to a queue. Setup is replayed automatically on reconnect
   * by `amqp-connection-manager`, so callers do not need to re-register
   * the consumer after a broker bounce.
   */
  async consume(
    queue: string,
    handler: (msg: amqp.ConsumeMessage) => Promise<void> | void,
    options: amqp.Options.Consume & { prefetch?: number } = {}
  ): Promise<ChannelWrapper> {
    const manager = this.connection.getManager();
    const { prefetch, ...consumeOpts } = options;
    const wrapper = manager.createChannel({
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
   * Mint a raw amqplib `Channel` for callers that need direct control
   * (prefetch / consume / ack / nack). The channel lives on the
   * currently-connected amqplib `Connection`; if the broker reconnects,
   * existing channels are closed and callers must recreate them.
   */
  async createChannel(): Promise<amqp.Channel> {
    const manager = this.connection.getManager();
    const connection = manager.connection;
    if (!connection) {
      throw new Error('RabbitMQ connection not initialized or currently disconnected');
    }
    return connection.createChannel();
  }

  /**
   * Backward-compat alias. `createConsumerChannel` was the original
   * method name; keep it so existing workers compile unchanged.
   */
  async createConsumerChannel(): Promise<amqp.Channel> {
    return this.createChannel();
  }
}
