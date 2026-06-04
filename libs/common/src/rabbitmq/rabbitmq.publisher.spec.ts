import { describe, expect, it, vi } from 'vitest';
import { MessageSigner } from './message.signer';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager';
import { RabbitmqPublisher } from './rabbitmq.publisher';

function buildConnection(channel: {
  publish?: ReturnType<typeof vi.fn>;
  assertExchange?: ReturnType<typeof vi.fn>;
  assertQueue?: ReturnType<typeof vi.fn>;
  bindQueue?: ReturnType<typeof vi.fn>;
  bindExchange?: ReturnType<typeof vi.fn>;
}) {
  return {
    getPublishChannel: () => channel,
    isConnected: () => true,
  } as unknown as RabbitmqConnectionManager;
}

function buildSigner(headers: Record<string, string> | null) {
  return { buildHeaders: () => headers } as unknown as MessageSigner;
}

describe('RabbitmqPublisher', () => {
  it('publishes JSON payloads with signing headers merged in', async () => {
    const publish = vi.fn().mockResolvedValue(undefined);
    const publisher = new RabbitmqPublisher(
      buildConnection({ publish }),
      buildSigner({ 'x-signature': 'sig', 'x-timestamp': 'ts', 'x-nonce': 'n' })
    );

    await publisher.publish('exch', 'rk.foo', { hello: 'world' }, { headers: { custom: 'h' } });

    expect(publish).toHaveBeenCalledTimes(1);
    const [exch, rk, content, opts] = publish.mock.calls[0]!;
    expect(exch).toBe('exch');
    expect(rk).toBe('rk.foo');
    expect((content as Buffer).toString()).toBe('{"hello":"world"}');
    expect(opts).toMatchObject({
      persistent: true,
      contentType: 'application/json',
      headers: { custom: 'h', 'x-signature': 'sig', 'x-timestamp': 'ts', 'x-nonce': 'n' },
    });
  });

  it('passes through unsigned when the signer returns null', async () => {
    const publish = vi.fn().mockResolvedValue(undefined);
    const publisher = new RabbitmqPublisher(buildConnection({ publish }), buildSigner(null));
    await publisher.publish('exch', 'rk', { ok: 1 });
    const opts = publish.mock.calls[0]![3];
    expect(opts.headers).toEqual({});
  });

  it('publishToExchange forwards to publish', async () => {
    const publish = vi.fn().mockResolvedValue(undefined);
    const publisher = new RabbitmqPublisher(buildConnection({ publish }), buildSigner(null));
    await publisher.publishToExchange('exch', 'rk', { x: 1 });
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('proxies assertExchange / assertQueue / bindQueue / bindExchange to the channel', async () => {
    const channel = {
      publish: vi.fn(),
      assertExchange: vi.fn().mockResolvedValue(undefined),
      assertQueue: vi.fn().mockResolvedValue(undefined),
      bindQueue: vi.fn().mockResolvedValue(undefined),
      bindExchange: vi.fn().mockResolvedValue(undefined),
    };
    const publisher = new RabbitmqPublisher(buildConnection(channel), buildSigner(null));

    await publisher.assertExchange('e', 'topic');
    await publisher.assertQueue('q');
    await publisher.bindQueue('q', 'e', 'rk');
    await publisher.bindExchange('dest', 'src', 'rk');

    expect(channel.assertExchange).toHaveBeenCalledWith('e', 'topic', { durable: true });
    expect(channel.assertQueue).toHaveBeenCalledWith('q', { durable: true });
    expect(channel.bindQueue).toHaveBeenCalledWith('q', 'e', 'rk');
    expect(channel.bindExchange).toHaveBeenCalledWith('dest', 'src', 'rk');
  });
});
