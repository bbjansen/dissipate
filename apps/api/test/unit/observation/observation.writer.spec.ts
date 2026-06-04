import { describe, expect, it, vi } from 'vitest';
import { ObservationWriter } from '../../../src/app/modules/observation/ingestion/writers/observation.writer';

const ITEM = {
  platform: 'x_twitter',
  platform_post_id: 'p1',
  platform_author_id: 'a1',
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  dp_epsilon: 1,
} as never;

describe('ObservationWriter', () => {
  it('insertFirstSighting executes the INSERT ... RETURNING and returns observation_id', async () => {
    const tx = { query: vi.fn().mockResolvedValue([{ observation_id: 'obs-1' }]) };
    const writer = new ObservationWriter();
    const id = await writer.insertFirstSighting(tx as never, {
      item: ITEM,
      collectorId: 'col-1',
      receivedAt: new Date().toISOString(),
    });
    expect(id).toBe('obs-1');
    expect(tx.query).toHaveBeenCalledTimes(1);
    expect(tx.query.mock.calls[0]![0]).toMatch(/INSERT INTO observations/);
  });

  it('insertFirstSighting returns null when RETURNING is empty', async () => {
    const tx = { query: vi.fn().mockResolvedValue([]) };
    const writer = new ObservationWriter();
    const id = await writer.insertFirstSighting(tx as never, {
      item: ITEM,
      collectorId: 'col-1',
      receivedAt: new Date().toISOString(),
    });
    expect(id).toBeNull();
  });

  it('incrementDuplicate runs an UPDATE on observations matching platform + post_id', async () => {
    const tx = { query: vi.fn().mockResolvedValue(undefined) };
    const writer = new ObservationWriter();
    await writer.incrementDuplicate(tx as never, 'x_twitter', 'p1');
    expect(tx.query).toHaveBeenCalledTimes(1);
    const [sql, params] = tx.query.mock.calls[0]!;
    expect(sql).toMatch(/UPDATE observations/);
    expect(params).toEqual(['x_twitter', 'p1']);
  });
});
