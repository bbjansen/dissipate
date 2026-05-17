import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    expect(args['x-message-ttl']).toBe(86400000);
    expect(args['x-delivery-limit']).toBe(3);
    expect(args['x-queue-type']).toBe('quorum');
  });

  it('wrapHandler propagates errors from the inner handler', async () => {
    const inner = vi.fn().mockRejectedValue(new Error('handler failed'));
    const wrapped = worker.wrapHandler(inner);
    await expect(wrapped({} as never)).rejects.toThrow('handler failed');
  });

  it('wrapHandler calls inner handler with the message', async () => {
    const inner = vi.fn().mockResolvedValue(undefined);
    const wrapped = worker.wrapHandler(inner);
    const msg = { observation_id: 'abc' };
    await wrapped(msg as never);
    expect(inner).toHaveBeenCalledWith(msg);
  });
});
