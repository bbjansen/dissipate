import { describe, it, expect, beforeEach } from 'vitest';
import { BaseWorker } from '../../src/common/base.worker';

class ConcreteWorker extends BaseWorker {
  readonly queueName = 'q.test';
}

describe('BaseWorker', () => {
  let worker: ConcreteWorker;

  beforeEach(() => {
    worker = new ConcreteWorker();
  });

  it('buildDlqArgs returns quorum queue config with correct DLQ routing key', () => {
    const args = worker.buildDlqArgs();
    expect(args['x-dead-letter-exchange']).toBe('dlq.quarantine');
    expect(args['x-dead-letter-routing-key']).toBe('q.test.dead');
    expect(args['x-message-ttl']).toBe(86_400_000);
    expect(args['x-delivery-limit']).toBe(3);
    expect(args['x-queue-type']).toBe('quorum');
  });
});
