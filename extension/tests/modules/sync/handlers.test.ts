import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock must be declared before importing modules that depend on it
vi.mock('../../../src/modules/sync/api-client', () => ({
  uploadJob: vi.fn().mockResolvedValue({ ok: true }),
  fetchScores: vi.fn().mockResolvedValue(null),
}));

import * as apiClient from '../../../src/modules/sync/api-client';
import { syncHandlers } from '../../../src/modules/sync/handlers';
import { enqueue, clear } from '../../../src/modules/sync/upload-queue';
import { wsClient } from '../../../src/modules/sync/ws-client';

// ─── Chrome storage mock (Promise-based) ─────────────────────────────────────

type ChangeListener = (
  changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
  area: string
) => void;

function makeStorage() {
  const listeners = new Set<ChangeListener>();
  function makeArea(areaName: string) {
    const backing = new Map<string, unknown>();
    return {
      get: vi.fn(async (key: string) => ({ [key]: backing.get(key) })),
      set: vi.fn(async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) {
          const old = backing.get(k);
          backing.set(k, v);
          for (const l of listeners) l({ [k]: { oldValue: old, newValue: v } }, areaName);
        }
      }),
      remove: vi.fn(async (key: string) => {
        const old = backing.get(key);
        backing.delete(key);
        for (const l of listeners) l({ [key]: { oldValue: old, newValue: undefined } }, areaName);
      }),
    };
  }
  return {
    local: makeArea('local'),
    session: makeArea('session'),
    onChanged: {
      addListener: vi.fn((l: ChangeListener) => listeners.add(l)),
      removeListener: vi.fn((l: ChangeListener) => listeners.delete(l)),
    },
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Fake chrome.runtime.MessageSender */
const fakeSender = {} as chrome.runtime.MessageSender;

/** Shorthand to call a named handler */
async function callHandler(type: string, payload: unknown) {
  const map = syncHandlers as Record<
    string,
    | ((
        msg: { type: string; payload: unknown },
        ctx: { sender: chrome.runtime.MessageSender }
      ) => Promise<unknown>)
    | undefined
  >;
  const handler = map[type];
  if (!handler) throw new Error(`No handler for ${type}`);
  return handler({ type, payload }, { sender: fakeSender });
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('syncHandlers', () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>).chrome = {
      ...(((globalThis as Record<string, unknown>).chrome as Record<string, unknown>) ?? {}),
      storage: makeStorage(),
      runtime: {
        sendMessage: vi.fn().mockResolvedValue({
          apiBaseUrl: 'https://api.dissipate.com',
          collectorHash: 'test-hash',
          tier: 2,
        }),
        id: 'test-extension-id',
      },
    };
    // Reset mock to default success
    vi.mocked(apiClient.uploadJob).mockResolvedValue({ ok: true });
  });

  afterEach(async () => {
    await clear();
    vi.restoreAllMocks();
  });

  describe('ENQUEUE_UPLOAD', () => {
    it('is defined', () => {
      expect(syncHandlers['ENQUEUE_UPLOAD']).toBeTypeOf('function');
    });

    it('returns queued:false when upload succeeds immediately', async () => {
      vi.mocked(apiClient.uploadJob).mockResolvedValue({ ok: true });
      const result = (await callHandler('ENQUEUE_UPLOAD', {
        batch: [{ id: 'obs-1' }],
      })) as { queued: boolean; error: string | null };
      expect(result.queued).toBe(false);
      expect(result.error).toBeNull();
    });

    it('returns queued:true when upload fails', async () => {
      vi.mocked(apiClient.uploadJob).mockResolvedValue({ ok: false, error: 'network error' });
      const result = (await callHandler('ENQUEUE_UPLOAD', {
        batch: [{ id: 'obs-1' }],
      })) as { queued: boolean; error: string | null };
      expect(result.queued).toBe(true);
      expect(result.error).toBe('network error');
    });

    it('handles empty batch gracefully', async () => {
      vi.mocked(apiClient.uploadJob).mockResolvedValue({ ok: true });
      const result = (await callHandler('ENQUEUE_UPLOAD', { batch: [] })) as { queued: boolean };
      expect(result.queued).toBe(false);
    });

    it('handles missing payload gracefully', async () => {
      vi.mocked(apiClient.uploadJob).mockResolvedValue({ ok: true });
      const result = (await callHandler('ENQUEUE_UPLOAD', null)) as { queued: boolean };
      expect(result).toBeDefined();
    });
  });

  describe('FORCE_FLUSH', () => {
    it('is defined', () => {
      expect(syncHandlers['FORCE_FLUSH']).toBeTypeOf('function');
    });

    it('returns flushed:0 when queue is empty', async () => {
      const result = (await callHandler('FORCE_FLUSH', null)) as { flushed: number };
      expect(result.flushed).toBe(0);
    });

    it('drains the queue and returns count', async () => {
      vi.mocked(apiClient.uploadJob).mockResolvedValue({ ok: true });
      await enqueue({
        batch: [{ id: 'obs-1' }],
        enqueuedAt: new Date().toISOString(),
        attempts: 0,
      });
      const result = (await callHandler('FORCE_FLUSH', null)) as { flushed: number };
      expect(result.flushed).toBe(1);
    });
  });

  describe('GET_SYNC_STATUS', () => {
    it('is defined', () => {
      expect(syncHandlers['GET_SYNC_STATUS']).toBeTypeOf('function');
    });

    it('returns wsState, queueDepth, lastUploadAt, lastUploadError', async () => {
      const result = (await callHandler('GET_SYNC_STATUS', null)) as {
        wsState: string;
        queueDepth: number;
        lastUploadAt: string | null;
        lastUploadError: string | null;
      };
      expect(result.wsState).toBe(wsClient.state);
      expect(typeof result.queueDepth).toBe('number');
      expect(result.lastUploadAt).toBeNull();
      expect(result.lastUploadError).toBeNull();
    });

    it('reflects queue depth accurately', async () => {
      await enqueue({
        batch: [{ id: 'obs-1' }],
        enqueuedAt: new Date().toISOString(),
        attempts: 0,
      });
      await enqueue({
        batch: [{ id: 'obs-2' }],
        enqueuedAt: new Date().toISOString(),
        attempts: 0,
      });
      const result = (await callHandler('GET_SYNC_STATUS', null)) as { queueDepth: number };
      expect(result.queueDepth).toBe(2);
    });
  });
});
