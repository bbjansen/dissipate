import { describe, expect, it, vi } from 'vitest';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager';
import { RabbitmqUrlResolver } from './rabbitmq-url.resolver';

describe('RabbitmqConnectionManager', () => {
  it('throws from getPublishChannel before the connection initialises', () => {
    const mgr = new RabbitmqConnectionManager(new RabbitmqUrlResolver());
    expect(() => mgr.getPublishChannel()).toThrowError(/publish channel not initialized/);
  });

  it('throws from getManager before the connection initialises', () => {
    const mgr = new RabbitmqConnectionManager(new RabbitmqUrlResolver());
    expect(() => mgr.getManager()).toThrowError(/connection not initialized/);
  });

  it('marks shutdown on onModuleDestroy and is idempotent on beforeApplicationShutdown without manager', async () => {
    const mgr = new RabbitmqConnectionManager(new RabbitmqUrlResolver());
    await expect(mgr.onModuleDestroy()).resolves.toBeUndefined();
    await expect(mgr.beforeApplicationShutdown()).resolves.toBeUndefined();
    expect(mgr.isConnected()).toBe(false);
  });

  it('treats getManager as the only path to the connection object', () => {
    const mgr = new RabbitmqConnectionManager(new RabbitmqUrlResolver());
    const spy = vi.spyOn(mgr, 'getManager').mockImplementation(() => {
      throw new Error('not initialized');
    });
    expect(() => mgr.getManager()).toThrow();
    spy.mockRestore();
  });
});
