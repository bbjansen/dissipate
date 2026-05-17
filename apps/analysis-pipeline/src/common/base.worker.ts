/**
 * Shared DLQ configuration builder and handler wrapper utilities.
 *
 * Each NestJS worker extends this class and calls buildDlqArgs() when
 * registering its queue with @golevelup/nestjs-rabbitmq to ensure the
 * correct dead-letter and quorum queue arguments are applied uniformly.
 */
export abstract class BaseWorker {
  abstract readonly queueName: string;

  /**
   * Returns the RabbitMQ queue arguments required for:
   * - Routing dead-lettered messages to dlq.quarantine
   * - Quorum queue type (durability + delivery-limit enforcement)
   * - 24-hour TTL on DLQ messages
   * - 3 delivery attempts before dead-lettering
   */
  buildDlqArgs(): Record<string, unknown> {
    return {
      'x-dead-letter-exchange': 'dlq.quarantine',
      'x-dead-letter-routing-key': `${this.queueName}.dead`,
      'x-message-ttl': 86400000,    // 24 hours
      'x-delivery-limit': 3,
      'x-queue-type': 'quorum',
    };
  }

  /**
   * Wraps a message handler to catch unexpected errors.
   * In production, callers nack-with-requeue on error; the wrapper here
   * just ensures the error propagates so @golevelup can nack it.
   */
  wrapHandler<T>(fn: (msg: T) => Promise<void>): (msg: T) => Promise<void> {
    return async (msg: T): Promise<void> => {
      try {
        await fn(msg);
      } catch (err) {
        // @golevelup/nestjs-rabbitmq will nack if the handler throws.
        throw err;
      }
    };
  }
}
