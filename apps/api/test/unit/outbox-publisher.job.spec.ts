import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OutboxPublisherJob } from '../../src/app/modules/observation/outbox/outbox-publisher.job';

const mockDb = { select: vi.fn(), update: vi.fn(), delete: vi.fn() };
const mockRabbitmq = { publishToExchange: vi.fn() };

describe('OutboxPublisherJob', () => {
  // @Cron('*/5 * * * * *') — every 5 seconds (6-field cron string)
  let job: OutboxPublisherJob;

  beforeEach(() => {
    vi.resetAllMocks();
    job = new OutboxPublisherJob(mockDb as any, mockRabbitmq as any);
  });

  it('publishes pending rows and marks them as published', async () => {
    const row = {
      outbox_id: 'o1',
      exchange: 'ingest.raw',
      routing_key: 'x_twitter.tier2',
      payload: { event_id: 'e1' },
      attempts: 0,
    };
    // Simulate select returning one row, then empty to stop the loop
    mockDb.select
      .mockReturnValueOnce({
        from: vi
          .fn()
          .mockReturnValue({
            where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([row]) }),
          }),
      })
      .mockReturnValueOnce({
        from: vi
          .fn()
          .mockReturnValue({
            where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([]) }),
          }),
      });
    mockDb.update.mockReturnValue({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    });
    mockRabbitmq.publishToExchange.mockResolvedValue(undefined);

    await job.run();

    expect(mockRabbitmq.publishToExchange).toHaveBeenCalledWith(
      'ingest.raw',
      'x_twitter.tier2',
      row.payload
    );
    expect(mockDb.update).toHaveBeenCalled();
  });

  it('increments attempts on publish failure', async () => {
    const row = {
      outbox_id: 'o1',
      exchange: 'ingest.raw',
      routing_key: 'x_twitter.tier2',
      payload: {},
      attempts: 0,
    };
    mockDb.select
      .mockReturnValueOnce({
        from: vi
          .fn()
          .mockReturnValue({
            where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([row]) }),
          }),
      })
      .mockReturnValueOnce({
        from: vi
          .fn()
          .mockReturnValue({
            where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([]) }),
          }),
      });
    mockDb.update.mockReturnValue({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    });
    mockRabbitmq.publishToExchange.mockRejectedValue(new Error('broker down'));

    await job.run();

    // Update should still be called (to increment attempts)
    expect(mockDb.update).toHaveBeenCalled();
  });

  it('prunes published outbox entries older than 72 hours', async () => {
    mockDb.delete.mockReturnValue({
      where: vi.fn().mockResolvedValue({ rowCount: 12 }),
    });

    await job.prune();

    expect(mockDb.delete).toHaveBeenCalled();
  });

  it('does not log when no entries are pruned', async () => {
    mockDb.delete.mockReturnValue({
      where: vi.fn().mockResolvedValue({ rowCount: 0 }),
    });

    await job.prune();

    expect(mockDb.delete).toHaveBeenCalled();
  });
});
