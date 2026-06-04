import { Injectable } from '@nestjs/common';
import * as amqp from 'amqplib';
import { MessageSigner } from './message.signer.js';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager.js';

export type ExchangeType = 'topic' | 'fanout' | 'direct' | 'headers';

/**
 * Public publish-side API. Owns JSON encoding + HMAC-header attachment
 * and forwards to the shared publish channel exposed by
 * {@link RabbitmqConnectionManager}. Exchange / queue declarations also
 * live here so callers don't need to reach for the underlying channel.
 */
@Injectable()
export class RabbitmqPublisher {
  constructor(
    private readonly connection: RabbitmqConnectionManager,
    private readonly signer: MessageSigner
  ) {}

  isConnected(): boolean {
    return this.connection.isConnected();
  }

  /**
   * Publish a JSON payload to an exchange. Adds HMAC signing headers,
   * blocks on broker back-pressure via the underlying drain handling
   * inside `ChannelWrapper`.
   */
  // Mirrors amqplib's `Channel.publish(exchange, routingKey, content, options)`
  // signature — collapsing into a single options object would diverge from the
  // ecosystem contract every existing caller and worker expects.
  // eslint-disable-next-line max-params
  async publish(
    exchange: string,
    routingKey: string,
    payload: unknown,
    options: amqp.Options.Publish = {}
  ): Promise<void> {
    const channel = this.connection.getPublishChannel();
    const content = Buffer.from(JSON.stringify(payload));
    const signingHeaders = this.signer.buildHeaders(content);
    const mergedHeaders = {
      ...(options.headers ?? {}),
      ...(signingHeaders ?? {}),
    };
    await channel.publish(exchange, routingKey, content, {
      persistent: true,
      contentType: 'application/json',
      ...options,
      headers: mergedHeaders,
    });
  }

  /**
   * Backward-compat alias for the legacy publish entry point. Existing
   * callers in `apps/api` and `apps/analysis-pipeline` invoke this name;
   * new code should prefer {@link publish}.
   */
  async publishToExchange(exchange: string, routingKey: string, message: unknown): Promise<void> {
    await this.publish(exchange, routingKey, message);
  }

  async assertExchange(
    exchange: string,
    type: ExchangeType,
    options: amqp.Options.AssertExchange = { durable: true }
  ): Promise<void> {
    await this.connection.getPublishChannel().assertExchange(exchange, type, options);
  }

  async assertQueue(
    queue: string,
    options: amqp.Options.AssertQueue = { durable: true }
  ): Promise<void> {
    await this.connection.getPublishChannel().assertQueue(queue, options);
  }

  async bindQueue(queue: string, exchange: string, routingKey: string): Promise<void> {
    await this.connection.getPublishChannel().bindQueue(queue, exchange, routingKey);
  }

  async bindExchange(destination: string, source: string, routingKey: string): Promise<void> {
    await this.connection.getPublishChannel().bindExchange(destination, source, routingKey);
  }
}
