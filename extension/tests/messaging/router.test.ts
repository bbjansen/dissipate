import { describe, it, expect } from 'vitest';
import { createRouter } from '../../src/messaging/router';
import { defineHandlers } from '../../src/messaging/handler-registry';

describe('router', () => {
  it('dispatches to the registered handler', async () => {
    const router = createRouter();
    router.register(defineHandlers({ PING: async () => ({ pong: true }) }));
    const result = await router.handle({ type: 'PING' } as any, {} as any);
    expect(result).toEqual({ ok: true, value: { pong: true } });
  });
  it('returns typed error on unknown message type', async () => {
    const router = createRouter();
    const result = await router.handle({ type: 'NOPE' } as any, {} as any);
    expect(result).toEqual({ ok: false, error: { code: 'UNKNOWN_MESSAGE', message: expect.stringContaining('NOPE') } });
  });
  it('catches handler errors and returns typed result', async () => {
    const router = createRouter();
    router.register(defineHandlers({ BAD: async () => { throw new Error('boom'); } }));
    const result = await router.handle({ type: 'BAD' } as any, {} as any);
    expect(result).toEqual({ ok: false, error: { code: 'HANDLER_ERROR', message: 'boom' } });
  });
});
