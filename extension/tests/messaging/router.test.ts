import { describe, it, expect, vi } from 'vitest';

import type { MessageEnvelope } from '../../src/messaging/envelope';
import { defineHandlers } from '../../src/messaging/handler-registry';
import { createRouter, type Policy } from '../../src/messaging/router';

const ctx = { sender: {} as chrome.runtime.MessageSender };

describe('router', () => {
  it('dispatches to the registered handler', async () => {
    const router = createRouter();
    router.register(defineHandlers({ PING: async () => ({ pong: true }) }));
    const result = await router.handle({ type: 'PING' } as MessageEnvelope, ctx);
    expect(result).toEqual({ ok: true, value: { pong: true } });
  });
  it('returns typed error on unknown message type', async () => {
    const router = createRouter();
    const result = await router.handle({ type: 'NOPE' } as MessageEnvelope, ctx);
    expect(result).toEqual({
      ok: false,
      error: { code: 'UNKNOWN_MESSAGE', message: expect.stringContaining('NOPE') },
    });
  });
  it('catches handler errors and returns typed result', async () => {
    const router = createRouter();
    router.register(
      defineHandlers({
        BAD: async () => {
          throw new Error('boom');
        },
      })
    );
    const result = await router.handle({ type: 'BAD' } as MessageEnvelope, ctx);
    expect(result).toEqual({ ok: false, error: { code: 'HANDLER_ERROR', message: 'boom' } });
  });

  describe('policy gating', () => {
    it('rejects with UNAUTHORIZED when policy denies', async () => {
      const policy: Policy = (type) => ({ allowed: false, reason: `denied ${type}` });
      const router = createRouter({ policy });
      router.register(defineHandlers({ PING: async () => ({ pong: true }) }));
      const result = await router.handle({ type: 'PING' } as MessageEnvelope, ctx);
      expect(result).toEqual({
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'denied PING' },
      });
    });

    it('does not invoke the handler when policy denies', async () => {
      const handler = vi.fn(async () => ({ ok: true }));
      const policy: Policy = () => ({ allowed: false, reason: 'no' });
      const router = createRouter({ policy });
      router.register(defineHandlers({ PING: handler }));
      await router.handle({ type: 'PING' } as MessageEnvelope, ctx);
      expect(handler).not.toHaveBeenCalled();
    });

    it('dispatches when policy allows', async () => {
      const policy: Policy = () => ({ allowed: true });
      const router = createRouter({ policy });
      router.register(defineHandlers({ PING: async () => ({ pong: true }) }));
      const result = await router.handle({ type: 'PING' } as MessageEnvelope, ctx);
      expect(result).toEqual({ ok: true, value: { pong: true } });
    });

    it('falls back to default-allow when no policy is supplied (with warning)', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      try {
        const router = createRouter();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('no policy supplied'));
        router.register(defineHandlers({ PING: async () => ({ pong: true }) }));
        const result = await router.handle({ type: 'PING' } as MessageEnvelope, ctx);
        expect(result).toEqual({ ok: true, value: { pong: true } });
      } finally {
        warn.mockRestore();
      }
    });
  });
});
