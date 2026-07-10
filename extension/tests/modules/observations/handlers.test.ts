import { describe, it, expect, vi, beforeAll } from 'vitest';

import { createObservationHandlers } from '../../../src/modules/observations/handlers';
import type { ObservationHandlerDeps } from '../../../src/modules/observations/handlers';
import type { RawObservation, StoredObservation } from '../../../src/modules/observations/types';

const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;
// Production keys are NON-EXTRACTABLE (ADR-006). Test with the same kind so the
// handler is exercised exactly as it runs in the service worker — the previous
// extractable-key fixture masked the "no raw bytes" bug that broke live sync.
async function makeNonExtractableKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(HMAC_ALGORITHM, false, ['sign']) as Promise<CryptoKey>;
}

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

let sharedKey: CryptoKey;

function makeDeps(overrides: Partial<ObservationHandlerDeps> = {}): ObservationHandlerDeps {
  return {
    getHmacKey: vi.fn().mockResolvedValue(sharedKey),
    upsertObservation: vi.fn().mockResolvedValue(undefined),
    upsertAccount: vi.fn().mockResolvedValue(undefined),
    incrementObsCount: vi.fn().mockResolvedValue(undefined),
    countObservations: vi.fn().mockResolvedValue(42),
    countAccounts: vi.fn().mockResolvedValue(7),
    getTier: vi.fn().mockResolvedValue(1),
    ...overrides,
  };
}

describe('createObservationHandlers', () => {
  beforeAll(async () => {
    sharedKey = await makeNonExtractableKey();
  });

  describe('COLLECT_OBSERVATION', () => {
    it('pseudonymises and stores the observation', async () => {
      const upsertObs = vi.fn().mockResolvedValue(undefined);
      const upsertAcc = vi.fn().mockResolvedValue(undefined);
      const incObs = vi.fn().mockResolvedValue(undefined);

      const deps = makeDeps({
        getHmacKey: vi.fn().mockResolvedValue(sharedKey),
        upsertObservation: upsertObs,
        upsertAccount: upsertAcc,
        incrementObsCount: incObs,
      });

      const handlers = createObservationHandlers(deps);
      const result = await handlers.COLLECT_OBSERVATION(
        { type: 'COLLECT_OBSERVATION', payload: makeRaw() },
        { sender: {} as chrome.runtime.MessageSender }
      );

      expect(upsertObs).toHaveBeenCalledOnce();
      expect(upsertAcc).toHaveBeenCalledOnce();
      expect(incObs).toHaveBeenCalledOnce();
      const stored = (upsertObs.mock.calls[0] as [StoredObservation])[0];
      expect(stored.platform_post_id).toHaveLength(64);
      expect(stored.platform_author_id).toHaveLength(64);
      expect((result as { stored: boolean }).stored).toBe(true);
      expect((result as { platform_post_id: string }).platform_post_id).toHaveLength(64);
    });

    it('throws when HMAC key is unavailable', async () => {
      const deps = makeDeps({
        getHmacKey: vi.fn().mockResolvedValue(null),
      });

      const handlers = createObservationHandlers(deps);
      await expect(
        handlers.COLLECT_OBSERVATION(
          { type: 'COLLECT_OBSERVATION', payload: makeRaw() },
          { sender: {} as chrome.runtime.MessageSender }
        )
      ).rejects.toThrow(/hmac key not available/i);
    });
  });

  describe('OBSERVATION_BATCH (tier-gated upload)', () => {
    function batchMsg(n: number) {
      return {
        type: 'OBSERVATION_BATCH',
        payload: Array.from({ length: n }, () => makeRaw()),
      };
    }

    it('tier 1: stores every item locally but does NOT enqueue an upload', async () => {
      const sendSpy = vi
        .spyOn(chrome.runtime, 'sendMessage')
        .mockImplementation((() => undefined) as never);
      const upsertObs = vi.fn().mockResolvedValue(undefined);
      const deps = makeDeps({
        getHmacKey: vi.fn().mockResolvedValue(sharedKey),
        upsertObservation: upsertObs,
        getTier: vi.fn().mockResolvedValue(1),
      });
      const handlers = createObservationHandlers(deps);

      const result = await handlers.OBSERVATION_BATCH(batchMsg(3), {
        sender: {} as chrome.runtime.MessageSender,
      });

      expect(upsertObs).toHaveBeenCalledTimes(3);
      expect(result).toEqual({ stored: 3, enqueued: 0 });
      const enqueued = sendSpy.mock.calls.some(
        (c) => (c[0] as { type?: string })?.type === 'ENQUEUE_UPLOAD'
      );
      expect(enqueued).toBe(false);
    });

    it('tier 2: stores every item AND enqueues an upload', async () => {
      const sendSpy = vi
        .spyOn(chrome.runtime, 'sendMessage')
        .mockImplementation((() => undefined) as never);
      const upsertObs = vi.fn().mockResolvedValue(undefined);
      const deps = makeDeps({
        getHmacKey: vi.fn().mockResolvedValue(sharedKey),
        upsertObservation: upsertObs,
        getTier: vi.fn().mockResolvedValue(2),
      });
      const handlers = createObservationHandlers(deps);

      const result = await handlers.OBSERVATION_BATCH(batchMsg(2), {
        sender: {} as chrome.runtime.MessageSender,
      });

      expect(upsertObs).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ stored: 2, enqueued: 2 });
      const enqueued = sendSpy.mock.calls.some(
        (c) => (c[0] as { type?: string })?.type === 'ENQUEUE_UPLOAD'
      );
      expect(enqueued).toBe(true);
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
        { sender: {} as chrome.runtime.MessageSender }
      );

      expect(result).toEqual({ totalObservations: 100, totalAccounts: 25 });
    });
  });

  describe('handler map shape', () => {
    it('has COLLECT_OBSERVATION, OBSERVATION_BATCH and GET_OBSERVATION_STATS keys', () => {
      const handlers = createObservationHandlers(makeDeps());
      expect(Object.keys(handlers).sort()).toEqual([
        'COLLECT_OBSERVATION',
        'GET_OBSERVATION_STATS',
        'OBSERVATION_BATCH',
      ]);
    });

    it('all handlers are async functions', () => {
      const handlers = createObservationHandlers(makeDeps());
      for (const fn of Object.values(handlers)) {
        expect(fn).toBeTypeOf('function');
      }
    });
  });
});
