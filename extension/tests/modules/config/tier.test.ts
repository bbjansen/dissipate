import { describe, it, expect, beforeEach, vi } from 'vitest';

import {
  getTier,
  setTier,
  onTierChange,
  broadcastTierChange,
} from '../../../src/modules/config/tier';
import type { Tier } from '../../../src/modules/config/types';

// chrome stub is provided by tests/setup.ts

// Reset chrome.storage.local between tests.
function resetLocalStorage(): void {
  // Access the backing Map via the chrome stub (set up in setup.ts).
  // The stub's `set` with undefined clears; using the KV namespace key.
  (
    globalThis as unknown as {
      chrome: {
        storage: { local: { set: (items: Record<string, unknown>, cb?: () => void) => void } };
      };
    }
  ).chrome.storage.local.set({ 'tier:current': undefined });
}

describe('tier', () => {
  beforeEach(() => {
    resetLocalStorage();
  });

  describe('getTier()', () => {
    it('defaults to 1 when no value is stored', async () => {
      expect(await getTier()).toBe(1);
    });

    it('returns the stored tier', async () => {
      await setTier(2);
      expect(await getTier()).toBe(2);
    });

    it('returns 1 for invalid stored values', async () => {
      // Seed storage directly with an invalid value using the KV namespace key.
      (
        globalThis as unknown as {
          chrome: {
            storage: { local: { set: (items: Record<string, unknown>, cb?: () => void) => void } };
          };
        }
      ).chrome.storage.local.set({ 'tier:current': 99 });
      expect(await getTier()).toBe(1);
    });
  });

  describe('setTier()', () => {
    it('persists valid tier values', async () => {
      for (const tier of [1, 2, 3] as Tier[]) {
        await setTier(tier);
        expect(await getTier()).toBe(tier);
      }
    });

    it('throws for invalid tier values', async () => {
      await expect(setTier(0 as never)).rejects.toThrow('Invalid tier');
      await expect(setTier(4 as never)).rejects.toThrow('Invalid tier');
    });
  });

  describe('onTierChange()', () => {
    it('fires callback when tier is set', async () => {
      const callback = vi.fn();
      const unsubscribe = onTierChange(callback);

      await setTier(2);
      expect(callback).toHaveBeenCalledOnce();
      expect(callback).toHaveBeenCalledWith(2);

      unsubscribe();
    });

    it('does not fire callback after unsubscribe', async () => {
      const callback = vi.fn();
      const unsubscribe = onTierChange(callback);
      unsubscribe();

      await setTier(3);
      expect(callback).not.toHaveBeenCalled();
    });

    it('multiple listeners all receive the new tier', async () => {
      const cb1 = vi.fn();
      const cb2 = vi.fn();
      const unsub1 = onTierChange(cb1);
      const unsub2 = onTierChange(cb2);

      await setTier(2);
      expect(cb1).toHaveBeenCalledWith(2);
      expect(cb2).toHaveBeenCalledWith(2);

      unsub1();
      unsub2();
    });

    it('a throwing listener does not break the write or other listeners', async () => {
      const throwing = vi.fn().mockImplementation(() => {
        throw new Error('listener error');
      });
      const safe = vi.fn();
      const unsub1 = onTierChange(throwing);
      const unsub2 = onTierChange(safe);

      // setTier should not throw despite the bad listener.
      await expect(setTier(3)).resolves.toBeUndefined();
      expect(safe).toHaveBeenCalledWith(3);

      unsub1();
      unsub2();
    });
  });

  describe('broadcastTierChange()', () => {
    it('writes a dissipate_broadcast entry to chrome.storage.local', async () => {
      broadcastTierChange(2);

      const result = await new Promise<Record<string, unknown>>((resolve) => {
        (
          globalThis as unknown as {
            chrome: {
              storage: {
                local: { get: (keys: string[], cb: (r: Record<string, unknown>) => void) => void };
              };
            };
          }
        ).chrome.storage.local.get(['notifications:broadcast'], resolve);
      });

      const broadcast = result['notifications:broadcast'] as
        | {
            type: string;
            tier: number;
            ts: number;
          }
        | undefined;
      expect(broadcast).toBeDefined();
      expect(broadcast?.type).toBe('dissipate:tier-changed');
      expect(broadcast?.tier).toBe(2);
      expect(typeof broadcast?.ts).toBe('number');
    });
  });
});
