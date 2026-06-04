import { describe, expect, it, vi } from 'vitest';
import { EventLogWriter } from '../../../src/app/modules/observation/ingestion/writers/event-log.writer';

describe('EventLogWriter', () => {
  it('inserts an events_log row and returns the generated event_id', async () => {
    const tx = { query: vi.fn().mockResolvedValue([{ event_id: 'evt-123' }]) };
    const writer = new EventLogWriter();

    const eventId = await writer.write(tx as never, {
      collectorId: 'col-1',
      item: {
        platform: 'x_twitter',
        platform_post_id: 'p1',
      } as never,
      safePayload: { x: 1 },
      contentHash: 'sha-1',
      isDuplicate: false,
    });

    expect(eventId).toBe('evt-123');
    expect(tx.query).toHaveBeenCalledTimes(1);
    const params = tx.query.mock.calls[0]![1];
    expect(params[0]).toBe('col-1');
    expect(params[2]).toBe('p1');
    expect(params[3]).toBe('observation');
    expect(params[4]).toBe('sha-1');
    expect(params[6]).toBe(false);
  });

  it('throws when the INSERT does not return a row', async () => {
    const tx = { query: vi.fn().mockResolvedValue([]) };
    const writer = new EventLogWriter();
    await expect(
      writer.write(tx as never, {
        collectorId: 'c',
        item: { platform: 'x', platform_post_id: 'p' } as never,
        safePayload: {},
        contentHash: 'h',
        isDuplicate: false,
      })
    ).rejects.toThrow(/event_log/);
  });
});
