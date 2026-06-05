import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OutboxPublisherJob } from '../../src/app/modules/observation/outbox/outbox-publisher.job';
import type { Repository } from 'typeorm';
import type { Outbox } from '@dissipate/persistence/database/entities/outbox.entity';
import type { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';

/**
 * Re-authored for the TypeORM-era OutboxPublisherJob (sub-project B).
 *
 * The pre-refactor spec mocked a Drizzle select/update chain (`db.select`,
 * `db.update`, `db.delete`). The current implementation calls
 *   outboxRepo.createQueryBuilder('o').where(...).andWhere(...).limit(...).getMany()
 * to poll, then chained .update().set().where().execute() statements to mark
 * rows published / increment attempts, and `outboxRepo.delete({...})` for
 * the prune. The mocks below model that exact surface.
 */
interface QueryBuilderMock {
  where: ReturnType<typeof vi.fn>;
  andWhere: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  getMany: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  execute: ReturnType<typeof vi.fn>;
}

function buildQb(getManyImpls: Array<unknown[]>): QueryBuilderMock {
  const queue = [...getManyImpls];
  const qb = {
    where: vi.fn(),
    andWhere: vi.fn(),
    limit: vi.fn(),
    getMany: vi.fn().mockImplementation(async () => queue.shift() ?? []),
    update: vi.fn(),
    set: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
  };
  qb.where.mockReturnValue(qb);
  qb.andWhere.mockReturnValue(qb);
  qb.limit.mockReturnValue(qb);
  qb.update.mockReturnValue(qb);
  qb.set.mockReturnValue(qb);
  return qb;
}

describe('OutboxPublisherJob', () => {
  let qb: QueryBuilderMock;
  let outboxRepo: {
    createQueryBuilder: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let rabbitmq: { publishToExchange: ReturnType<typeof vi.fn> };
  let job: OutboxPublisherJob;

  function setup(getManyImpls: Array<unknown[]>) {
    qb = buildQb(getManyImpls);
    outboxRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(qb),
      delete: vi.fn().mockResolvedValue({ affected: 0 }),
    };
    rabbitmq = { publishToExchange: vi.fn() };
    job = new OutboxPublisherJob(
      outboxRepo as unknown as Repository<Outbox>,
      rabbitmq as unknown as RabbitmqPublisher
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('publishes pending rows and issues an update to mark them as published', async () => {
    const row = {
      outbox_id: 'o1',
      exchange: 'ingest.raw',
      routing_key: 'x_twitter.tier2',
      payload: { event_id: 'e1' },
      attempts: 0,
    };
    setup([[row], []]); // one batch, then empty to stop the loop
    rabbitmq.publishToExchange.mockResolvedValue(undefined);

    await job.run();

    expect(rabbitmq.publishToExchange).toHaveBeenCalledWith(
      'ingest.raw',
      'x_twitter.tier2',
      row.payload
    );
    // The success path issues an update().set({ published_at: ... }).where(...).execute()
    expect(qb.update).toHaveBeenCalled();
    expect(qb.set).toHaveBeenCalled();
    expect(qb.execute).toHaveBeenCalled();
  });

  it('increments attempts when publishToExchange rejects', async () => {
    const row = {
      outbox_id: 'o1',
      exchange: 'ingest.raw',
      routing_key: 'x_twitter.tier2',
      payload: {},
      attempts: 0,
    };
    setup([[row], []]);
    rabbitmq.publishToExchange.mockRejectedValue(new Error('broker down'));

    await job.run();

    // The error path still issues an update, this time bumping `attempts` and
    // writing last_error.
    expect(qb.set).toHaveBeenCalledWith(expect.objectContaining({ last_error: 'broker down' }));
    expect(qb.execute).toHaveBeenCalled();
  });

  it('prune issues a delete keyed on published_at < cutoff and logs when rows were removed', async () => {
    setup([[]]);
    outboxRepo.delete.mockResolvedValue({ affected: 12 });

    await job.prune();

    expect(outboxRepo.delete).toHaveBeenCalledOnce();
    const arg = outboxRepo.delete.mock.calls[0]?.[0] as { published_at: unknown };
    expect(arg).toHaveProperty('published_at');
  });

  it('prune is a quiet no-op when no rows were affected', async () => {
    setup([[]]);
    outboxRepo.delete.mockResolvedValue({ affected: 0 });

    await job.prune();

    expect(outboxRepo.delete).toHaveBeenCalledOnce();
  });
});
