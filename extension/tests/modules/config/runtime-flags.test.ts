import { describe, it, expect, beforeEach } from 'vitest';

import { getDebugMode, setDebugMode } from '../../../src/modules/config/runtime-flags';

// chrome stub is provided by tests/setup.ts

function resetLocalStorage(): void {
  (
    globalThis as unknown as {
      chrome: {
        storage: { local: { set: (items: Record<string, unknown>, cb?: () => void) => void } };
      };
    }
  ).chrome.storage.local.set({ dissipate_debug: undefined });
}

describe('runtime-flags', () => {
  beforeEach(() => {
    resetLocalStorage();
  });

  describe('getDebugMode()', () => {
    it('returns false when no value is stored', async () => {
      expect(await getDebugMode()).toBe(false);
    });

    it('returns false when stored value is explicitly false', async () => {
      await setDebugMode(false);
      expect(await getDebugMode()).toBe(false);
    });

    it('returns true when debug is enabled', async () => {
      await setDebugMode(true);
      expect(await getDebugMode()).toBe(true);
    });
  });

  describe('setDebugMode()', () => {
    it('persists true', async () => {
      await setDebugMode(true);
      expect(await getDebugMode()).toBe(true);
    });

    it('persists false', async () => {
      await setDebugMode(true);
      await setDebugMode(false);
      expect(await getDebugMode()).toBe(false);
    });

    it('is idempotent', async () => {
      await setDebugMode(true);
      await setDebugMode(true);
      expect(await getDebugMode()).toBe(true);
    });
  });
});
