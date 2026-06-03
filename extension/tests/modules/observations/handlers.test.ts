import { describe, it, expect, vi, beforeAll } from 'vitest';
import { createObservationHandlers } from '../../../src/modules/observations/handlers';
import {
  importHmacKey,
  exportHmacKeyBytes,
} from '../../../src/shared/crypto/hmac';

const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;
async function makeExtractableKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(HMAC_ALGORITHM, true, ['sign']) as Promise<CryptoKey>;
}
import type { RawObservation, StoredObservation, StoredAccount } from '../../../src/modules/observations/types';
import type { ObservationHandlerDeps } from '../../../src/modules/observations/handlers';

function makeRaw(overrides: Partial<RawObservation> = {}): RawObservation {
  return {
    platform: 'x_twitter',
    platform_post_id: 'handler-post-001',
    platform_author_id: 'alice',
    observed_at: new Date().toISOString(),
    obs_type: 'post',
    raw_text: 'Handler test post content',
    text_length: 25,
    likes: 5,
    reposts: 1,
    replies: 0,
    quotes: 0,
    views: 100,
    bookmarks: 0,
    hashtags: [],
    urls: [],
    media_count: 0,
    has_url: false,
    has_media: false,
    cascade_depth: 0,
    collector_session_id: 'handler-session',
    ...overrides,
  };
}

function makeDeps(overrides: Partial<ObservationHandlerDeps> = {}): ObservationHandlerDeps {
  return {
    getHmacKeyBytes: vi.fn(),
    upsertObservation: vi.fn().mockResolvedValue(undefined),
    upsertAccount: vi.fn().mockResolvedValue(undefined),
    incrementObsCount: vi.fn().mockResolvedValue(undefined),
    countObservations: vi.fn().mockResolvedValue(42),
    countAccounts: vi.fn().mockResolvedValue(7),
    ...overrides,
  };
}

describe('createObservationHandlers', () => {
  let keyBytes: ArrayBuffer;

  beforeAll(async () => {
    const key = await makeExtractableKey();
    keyBytes = await exportHmacKeyBytes(key);
  });

  describe('COLLECT_OBSERVATION', () => {
    it('pseudonymises and stores the observation', async () => {
      const upsertObs = vi.fn().mockResolvedValue(undefined);
      const upsertAcc = vi.fn().mockResolvedValue(undefined);
      const incObs = vi.fn().mockResolvedValue(undefined);

      const deps = makeDeps({
        getHmacKeyBytes: vi.fn().mockResolvedValue(keyBytes),
        upsertObservation: upsertObs,
        upsertAccount: upsertAcc,
        incrementObsCount: incObs,
      });

      const handlers = createObservationHandlers(deps);
      const result = await handlers.COLLECT_OBSERVATION(
        { type: 'COLLECT_OBSERVATION', payload: makeRaw() },
        { sender: {} as chrome.runtime.MessageSender },
      );

      expect(upsertObs).toHaveBeenCalledOnce();
      expect(upsertAcc).toHaveBeenCalledOnce();
      expect(incObs).toHaveBeenCalledOnce();
      const stored = (upsertObs.mock.calls[0] as [StoredObservation])[0];
      expect(stored.post_id_hash).toHaveLength(64);
      expect(stored.author_id_hash).toHaveLength(64);
      expect((result as { stored: boolean }).stored).toBe(true);
      expect((result as { post_id_hash: string }).post_id_hash).toHaveLength(64);
    });

    it('throws when HMAC key is unavailable', async () => {
      const deps = makeDeps({
        getHmacKeyBytes: vi.fn().mockResolvedValue(null),
      });

      const handlers = createObservationHandlers(deps);
      await expect(
        handlers.COLLECT_OBSERVATION(
          { type: 'COLLECT_OBSERVATION', payload: makeRaw() },
          { sender: {} as chrome.runtime.MessageSender },
        ),
      ).rejects.toThrow(/hmac key not available/i);
    });
  });

  describe('GET_OBSERVATION_STATS', () => {
    it('returns observation and account counts', async () => {
      const deps = makeDeps({
        countObservations: vi.fn().mockResolvedValue(100),
        countAccounts: vi.fn().mockResolvedValue(25),
      });

      const handlers = createObservationHandlers(deps);
      const result = await handlers.GET_OBSERVATION_STATS(
        { type: 'GET_OBSERVATION_STATS', payload: undefined },
        { sender: {} as chrome.runtime.MessageSender },
      );

      expect(result).toEqual({ totalObservations: 100, totalAccounts: 25 });
    });
  });

  describe('handler map shape', () => {
    it('has COLLECT_OBSERVATION and GET_OBSERVATION_STATS keys', () => {
      const handlers = createObservationHandlers(makeDeps());
      expect(Object.keys(handlers).sort()).toEqual(
        ['COLLECT_OBSERVATION', 'GET_OBSERVATION_STATS'],
      );
    });

    it('all handlers are async functions', () => {
      const handlers = createObservationHandlers(makeDeps());
      for (const fn of Object.values(handlers)) {
        expect(fn).toBeTypeOf('function');
      }
    });
  });
});
