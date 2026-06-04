import { describe, expect, it, vi } from 'vitest';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager';
import { RabbitmqConsumer } from './rabbitmq.consumer';

function buildConnection(channelMock: {
  consume?: ReturnType<typeof vi.fn>;
  waitForConnect?: ReturnType<typeof vi.fn>;
}) {
  const manager = {
    createChannel: vi.fn().mockReturnValue(channelMock),
    connection: {
      createChannel: vi.fn().mockResolvedValue({ kind: 'raw-channel' }),
    },
  };
  return {
    manager,
    connection: {
      getManager: () => manager,
    } as unknown as RabbitmqConnectionManager,
  };
}

describe('RabbitmqConsumer', () => {
  it('creates a per-queue channel and forwards messages to the handler', async () => {
    const handler = vi.fn();
    const channel = {
      consume: vi.fn().mockResolvedValue(undefined),
      waitForConnect: vi.fn().mockResolvedValue(undefined),
    };
    const { connection, manager } = buildConnection(channel);
    const consumer = new RabbitmqConsumer(connection);

    await consumer.consume('queue.a', handler, { prefetch: 4, noAck: false });

    expect(manager.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'rabbitmq-service.consume.queue.a',
        confirm: false,
      })
    );
    expect(channel.waitForConnect).toHaveBeenCalled();
    // consume is called with (queue, callback, options); prefetch is consumed by setup, not by consume
    expect(channel.consume).toHaveBeenCalledTimes(1);
    const [queue, cb, opts] = channel.consume.mock.calls[0]!;
    expect(queue).toBe('queue.a');
    expect(opts).toEqual({ noAck: false });

    // exercise the callback path so the handler gets the message
    cb({ content: Buffer.from('hi') });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('createChannel returns a raw amqplib channel from the live connection', async () => {
    const { connection, manager } = buildConnection({});
    const consumer = new RabbitmqConsumer(connection);
    const ch = await consumer.createChannel();
    expect(ch).toEqual({ kind: 'raw-channel' });
    expect(manager.connection.createChannel).toHaveBeenCalled();
  });

  it('createConsumerChannel is an alias of createChannel', async () => {
    const { connection } = buildConnection({});
    const consumer = new RabbitmqConsumer(connection);
    const ch = await consumer.createConsumerChannel();
    expect(ch).toEqual({ kind: 'raw-channel' });
  });

  it('throws when no live connection exists', async () => {
    const manager = { connection: null };
    const conn = { getManager: () => manager } as unknown as RabbitmqConnectionManager;
    const consumer = new RabbitmqConsumer(conn);
    await expect(consumer.createChannel()).rejects.toThrow(/connection not initialized/);
  });
});
