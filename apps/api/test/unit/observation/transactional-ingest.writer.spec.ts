import { describe, expect, it, vi } from 'vitest';
import { TransactionalIngestWriter } from '../../../src/app/modules/observation/ingestion/transactional-ingest.writer';

function buildDataSource() {
  const tx: { query: ReturnType<typeof vi.fn> } = { query: vi.fn() };
  return {
    ds: {
      transaction: vi.fn(async (cb: (entityManager: typeof tx) => Promise<unknown>) => cb(tx)),
    },
    tx,
  };
}

const ITEM = {
  platform: 'x_twitter',
  platform_post_id: 'p1',
  platform_author_id: 'a1',
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  dp_epsilon: 1,
} as never;

const BASE_INPUT = {
  item: ITEM,
  collectorId: 'col-1',
  collectorTrustScore: 0.9,
  receivedAt: new Date().toISOString(),
  contentHash: 'h',
  safePayload: { x: 1 },
  extensionVersion: 'v1.0',
  tier: 3 as const,
};

describe('TransactionalIngestWriter', () => {
  it('first-sighting path calls all five writers and returns (eventId, observationId)', async () => {
    const { ds } = buildDataSource();
    const eventLogWriter = { write: vi.fn().mockResolvedValue('evt-1') };
    const accountUpserter = { upsert: vi.fn().mockResolvedValue(undefined) };
    const observationWriter = {
      insertFirstSighting: vi.fn().mockResolvedValue('obs-1'),
      incrementDuplicate: vi.fn(),
    };
    const collectorStatsUpdater = { bump: vi.fn().mockResolvedValue(undefined) };
    const outboxWriter = { write: vi.fn().mockResolvedValue(undefined) };

    const writer = new TransactionalIngestWriter(
      ds as never,
      eventLogWriter as never,
      accountUpserter as never,
      observationWriter as never,
      collectorStatsUpdater as never,
      outboxWriter as never
    );

    const result = await writer.runInsideTx({ ...BASE_INPUT, isDuplicate: false });

    expect(result).toEqual({ eventId: 'evt-1', observationId: 'obs-1' });
    expect(eventLogWriter.write).toHaveBeenCalledOnce();
    expect(accountUpserter.upsert).toHaveBeenCalledWith(expect.anything(), 'a1', 'x_twitter');
    expect(observationWriter.insertFirstSighting).toHaveBeenCalledOnce();
    expect(observationWriter.incrementDuplicate).not.toHaveBeenCalled();
    expect(collectorStatsUpdater.bump).toHaveBeenCalledWith(expect.anything(), 'col-1', false);
    expect(outboxWriter.write).toHaveBeenCalledOnce();
  });

  it('duplicate path increments instead of inserting and returns null observationId', async () => {
    const { ds } = buildDataSource();
    const writer = new TransactionalIngestWriter(
      ds as never,
      { write: vi.fn().mockResolvedValue('evt-1') } as never,
      { upsert: vi.fn() } as never,
      {
        insertFirstSighting: vi.fn(),
        incrementDuplicate: vi.fn().mockResolvedValue(undefined),
      } as never,
      { bump: vi.fn() } as never,
      { write: vi.fn() } as never
    );

    const result = await writer.runInsideTx({ ...BASE_INPUT, isDuplicate: true });

    expect(result).toEqual({ eventId: 'evt-1', observationId: null });
  });
});
