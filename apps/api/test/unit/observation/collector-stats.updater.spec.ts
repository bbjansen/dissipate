import { describe, expect, it, vi } from 'vitest';
import { CollectorStatsUpdater } from '../../../src/app/modules/observation/ingestion/writers/collector-stats.updater';

describe('CollectorStatsUpdater', () => {
  it('bumps total + accepted + unique on a non-duplicate', async () => {
    const tx = { query: vi.fn().mockResolvedValue(undefined) };
    const updater = new CollectorStatsUpdater();
    await updater.bump(tx as never, 'col-1', false);
    expect(tx.query).toHaveBeenCalledTimes(1);
    expect(tx.query.mock.calls[0]![1]).toEqual([false, 'col-1']);
  });

  it('bumps only total when isDuplicate=true', async () => {
    const tx = { query: vi.fn().mockResolvedValue(undefined) };
    const updater = new CollectorStatsUpdater();
    await updater.bump(tx as never, 'col-2', true);
    expect(tx.query.mock.calls[0]![1]).toEqual([true, 'col-2']);
  });
});
