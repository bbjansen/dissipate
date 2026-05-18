/**
 * Shared DLQ configuration builder and error boundary for AMQP consumers.
 */
export abstract class BaseWorker {
  abstract readonly queueName: string;

  buildDlqArgs(): Record<string, unknown> {
    return {
      'x-dead-letter-exchange':    'dlq.quarantine',
      'x-dead-letter-routing-key': `${this.queueName}.dead`,
      'x-message-ttl':             86_400_000,
      'x-delivery-limit':          3,
      'x-queue-type':              'quorum',
    };
  }
}
