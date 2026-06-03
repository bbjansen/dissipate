import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { uploadQueueStore } from '../../../src/storage/kv/namespaces/upload-queue.kv';
import type { UploadJob, JobResult } from '../../../src/modules/sync/types';
import {
  clear,
  drain,
  enqueue,
  peek,
  size,
} from '../../../src/modules/sync/upload-queue';

// ─── Chrome storage mock (Promise-based, required by local-area.ts) ──────────

type ChangeListener = (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void;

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

function makeJob(overrides: Partial<UploadJob> = {}): UploadJob {
  return {
    batch: [{ id: 'obs-1', platform: 'x_twitter' }],
    enqueuedAt: '2026-06-02T12:00:00.000Z',
    attempts: 0,
    ...overrides,
  };
}

async function okConsumer(_job: UploadJob): Promise<JobResult> {
  return { ok: true };
}

async function failConsumer(_job: UploadJob): Promise<JobResult> {
  return { ok: false, error: 'upload failed' };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('UploadQueue', () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>).chrome = {
      ...(((globalThis as Record<string, unknown>).chrome as Record<string, unknown>) ?? {}),
      storage: makeStorage(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('enqueue', () => {
    it('starts empty', async () => {
      expect(await size()).toBe(0);
    });

    it('increases queue depth after enqueue', async () => {
      await enqueue(makeJob());
      expect(await size()).toBe(1);
    });

    it('can enqueue multiple jobs', async () => {
      await enqueue(makeJob({ enqueuedAt: '2026-06-02T12:00:00.000Z' }));
      await enqueue(makeJob({ enqueuedAt: '2026-06-02T12:01:00.000Z' }));
      expect(await size()).toBe(2);
    });

    it('caps the queue at MAX_DEPTH (50) by dropping oldest', async () => {
      for (let i = 0; i < 55; i++) {
        await enqueue(makeJob({ batch: [{ seq: i }] }));
      }
      expect(await size()).toBe(50);
    });
  });

  describe('peek', () => {
    it('returns null when empty', async () => {
      expect(await peek()).toBeNull();
    });

    it('returns the first job without removing it', async () => {
      const job = makeJob({ batch: [{ id: 'first' }] });
      await enqueue(job);
      const peeked = await peek();
      expect(peeked?.batch[0]).toMatchObject({ id: 'first' });
      expect(await size()).toBe(1);
    });
  });

  describe('drain', () => {
    it('returns 0 when queue is empty', async () => {
      const count = await drain(okConsumer);
      expect(count).toBe(0);
    });

    it('removes successfully processed jobs', async () => {
      await enqueue(makeJob());
      await enqueue(makeJob());
      const processed = await drain(okConsumer);
      expect(processed).toBe(2);
      expect(await size()).toBe(0);
    });

    it('keeps failed jobs in the queue', async () => {
      await enqueue(makeJob());
      const processed = await drain(failConsumer);
      expect(processed).toBe(0);
      expect(await size()).toBe(1);
    });

    it('increments attempt count on failed jobs', async () => {
      const job = makeJob({ attempts: 0 });
      await enqueue(job);
      await drain(failConsumer);
      const remaining = await peek();
      expect(remaining?.attempts).toBe(1);
    });

    it('processes jobs in order (FIFO)', async () => {
      const processed: unknown[] = [];
      await enqueue(makeJob({ batch: [{ seq: 1 }] }));
      await enqueue(makeJob({ batch: [{ seq: 2 }] }));
      await drain(async (job) => {
        processed.push(job.batch[0]);
        return { ok: true };
      });
      expect((processed[0] as { seq: number }).seq).toBe(1);
      expect((processed[1] as { seq: number }).seq).toBe(2);
    });

    it('mixed success/failure: removes successful, keeps failed', async () => {
      await enqueue(makeJob({ batch: [{ seq: 1 }] }));
      await enqueue(makeJob({ batch: [{ seq: 2 }] }));
      let call = 0;
      const processed = await drain(async (_job) => {
        call++;
        return call === 1 ? { ok: true } : { ok: false, error: 'fail' };
      });
      expect(processed).toBe(1);
      expect(await size()).toBe(1);
      const remaining = await peek();
      expect(remaining?.batch[0]).toMatchObject({ seq: 2 });
    });

    it('handles consumer exceptions gracefully', async () => {
      await enqueue(makeJob());
      const processed = await drain(async (_job) => {
        throw new Error('boom');
      });
      expect(processed).toBe(0);
      expect(await size()).toBe(1);
    });
  });

  describe('clear', () => {
    it('empties the queue', async () => {
      await enqueue(makeJob());
      await enqueue(makeJob());
      await clear();
      expect(await size()).toBe(0);
    });
  });

  describe('idempotency — legacy bare-batch format', () => {
    it('handles legacy format (bare observation arrays without envelope)', async () => {
      // Simulate old format: array of bare observation arrays (no __meta slot)
      const legacyQueue = [
        [{ platform_post_id: 'abc', platform_author_id: 'def' }],
      ];
      await uploadQueueStore.set(legacyQueue);
      // Should be readable as a job
      const job = await peek();
      expect(job).not.toBeNull();
      expect(Array.isArray(job?.batch)).toBe(true);
    });
  });
});
