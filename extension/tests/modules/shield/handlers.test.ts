import { describe, it, expect, beforeEach } from 'vitest';

import { shieldHandlers } from '../../../src/modules/shield/handlers';
import { set, bulkSet, clearLocalLayer } from '../../../src/modules/shield/score-cache';
import type { FlaggedAccountCacheEntry } from '../../../src/modules/shield/types';

// ── Helpers ────────────────────────────────────────────────────────────────

const STUB_CTX = { sender: {} };

function callHandler(type: string, payload: unknown): Promise<unknown> {
  const handler = shieldHandlers[type as keyof typeof shieldHandlers];
  if (!handler) throw new Error(`No handler for ${type}`);
  return (
    handler as (msg: { type: string; payload: unknown }, ctx: typeof STUB_CTX) => Promise<unknown>
  )({ type, payload }, STUB_CTX);
}

const ENTRY: FlaggedAccountCacheEntry = {
  s: 'high',
  a: 0.8,
  c: 0.6,
  r: 'Coordinated post',
  cam: ['camp-1'],
};

// ── Tests ──────────────────────────────────────────────────────────────────

describe('shield handlers', () => {
  beforeEach(() => {
    clearLocalLayer();
    bulkSet({});
  });

  describe('GET_SHIELD_DECISION', () => {
    it('returns flagged=false for an unknown handle', async () => {
      const result = await callHandler('GET_SHIELD_DECISION', { handle: 'unknown' });
      expect(result).toEqual({ flagged: false, entry: null });
    });

    it('returns flagged=true with entry for a known handle', async () => {
      set('alice', ENTRY);
      const result = await callHandler('GET_SHIELD_DECISION', { handle: 'alice' });
      expect(result).toEqual({ flagged: true, entry: ENTRY });
    });

    it('normalises handle to lowercase', async () => {
      set('bob', ENTRY);
      const result = (await callHandler('GET_SHIELD_DECISION', { handle: 'BOB' })) as {
        flagged: boolean;
      };
      expect(result.flagged).toBe(true);
    });
  });

  describe('SHIELD_FEEDBACK', () => {
    it('returns ok=true', async () => {
      const result = await callHandler('SHIELD_FEEDBACK', {
        handle: 'charlie',
        verdict: 'incorrect',
      });
      expect(result).toEqual({ ok: true });
    });

    it('invalidates the cache entry for the reported handle', async () => {
      set('dave', ENTRY);
      await callHandler('SHIELD_FEEDBACK', { handle: 'dave', verdict: 'incorrect' });

      const afterResult = (await callHandler('GET_SHIELD_DECISION', { handle: 'dave' })) as {
        flagged: boolean;
      };
      expect(afterResult.flagged).toBe(false);
    });
  });

  describe('INVALIDATE_SHIELD_CACHE', () => {
    it('returns ok=true', async () => {
      const result = await callHandler('INVALIDATE_SHIELD_CACHE', { handle: 'eve' });
      expect(result).toEqual({ ok: true });
    });

    it('removes the entry from the cache', async () => {
      set('frank', ENTRY);
      await callHandler('INVALIDATE_SHIELD_CACHE', { handle: 'frank' });

      const after = (await callHandler('GET_SHIELD_DECISION', { handle: 'frank' })) as {
        flagged: boolean;
      };
      expect(after.flagged).toBe(false);
    });

    it('is a no-op for an unknown handle', async () => {
      await expect(callHandler('INVALIDATE_SHIELD_CACHE', { handle: 'nobody' })).resolves.toEqual({
        ok: true,
      });
    });
  });

  describe('handler map shape', () => {
    it('exports exactly the three expected handler keys', () => {
      const keys = Object.keys(shieldHandlers).sort();
      expect(keys).toEqual(['GET_SHIELD_DECISION', 'INVALIDATE_SHIELD_CACHE', 'SHIELD_FEEDBACK']);
    });

    it('all values are functions', () => {
      for (const handler of Object.values(shieldHandlers)) {
        expect(typeof handler).toBe('function');
      }
    });
  });
});
