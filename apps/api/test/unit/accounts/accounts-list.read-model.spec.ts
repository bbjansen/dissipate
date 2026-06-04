import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountsListReadModel } from '../../../src/app/modules/accounts/accounts-list.read-model';

interface FakeQueryBuilder {
  andWhere: ReturnType<typeof vi.fn>;
  addSelect: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  offset: ReturnType<typeof vi.fn>;
  clone: () => FakeQueryBuilder;
  getMany: ReturnType<typeof vi.fn>;
  getCount: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
}

function buildQb(): FakeQueryBuilder {
  const qb: any = {};
  qb.andWhere = vi.fn().mockReturnValue(qb);
  qb.addSelect = vi.fn().mockReturnValue(qb);
  qb.orderBy = vi.fn().mockReturnValue(qb);
  qb.limit = vi.fn().mockReturnValue(qb);
  qb.offset = vi.fn().mockReturnValue(qb);
  qb.where = vi.fn().mockReturnValue(qb);
  qb.clone = () => qb;
  qb.getMany = vi.fn().mockResolvedValue([]);
  qb.getCount = vi.fn().mockResolvedValue(0);
  return qb;
}

function buildDs(
  overrides: {
    qb?: FakeQueryBuilder;
    findOne?: any;
    find?: any;
    findAndCount?: any;
    query?: any;
  } = {}
) {
  const qb = overrides.qb ?? buildQb();
  const repo = {
    createQueryBuilder: vi.fn(() => qb),
    findOne: vi.fn(overrides.findOne ?? (async () => null)),
    find: vi.fn(overrides.find ?? (async () => [])),
    findAndCount: vi.fn(overrides.findAndCount ?? (async () => [[], 0])),
  };
  const ds = {
    getRepository: vi.fn(() => repo),
    query: vi.fn(overrides.query ?? (async () => [])),
  };
  return { ds, repo, qb };
}

describe('AccountsListReadModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('findAll returns a paginated response without filters', async () => {
    const qb = buildQb();
    qb.getMany.mockResolvedValue([{ platform_author_id: 'a-1' }]);
    qb.getCount.mockResolvedValue(1);
    const { ds } = buildDs({ qb });
    const model = new AccountsListReadModel(ds as never, { search: vi.fn() } as never);

    const result = await model.findAll({ page: 1, limit: 25 });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
  });

  it('findById returns the account when found', async () => {
    const { ds, repo } = buildDs({ findOne: async () => ({ platform_author_id: 'a-1' }) });
    const model = new AccountsListReadModel(ds as never, { search: vi.fn() } as never);
    const result = await model.findById('a-1');
    expect(result).toEqual({ platform_author_id: 'a-1' });
    expect(repo.findOne).toHaveBeenCalled();
  });

  it('findById returns null when not found', async () => {
    const { ds } = buildDs({ findOne: async () => null });
    const model = new AccountsListReadModel(ds as never, { search: vi.fn() } as never);
    expect(await model.findById('missing')).toBeNull();
  });

  it('getObservations forwards take/skip + DESC ordering to findAndCount', async () => {
    const { ds, repo } = buildDs({
      findAndCount: async () => [[{ observation_id: 'o-1' }], 1],
    });
    const model = new AccountsListReadModel(ds as never, { search: vi.fn() } as never);
    const result = await model.getObservations('a-1', { page: 1, limit: 50 });
    expect(result.items).toHaveLength(1);
    expect(repo.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({ order: { observed_at: 'DESC' }, take: 50, skip: 0 })
    );
  });

  it('getEdges returns the top-100 edges ordered by weight DESC', async () => {
    const qb = buildQb();
    qb.getMany.mockResolvedValue([{ edge_id: 'e-1', weight: 1 }]);
    const { ds } = buildDs({ qb });
    const model = new AccountsListReadModel(ds as never, { search: vi.fn() } as never);
    const result = await model.getEdges('a-1');
    expect(result).toHaveLength(1);
    expect(qb.orderBy).toHaveBeenCalledWith('e.weight', 'DESC');
    expect(qb.limit).toHaveBeenCalledWith(100);
  });

  it('getEntities runs the raw aggregation SQL and returns rows', async () => {
    const { ds } = buildDs({
      query: async () => [
        { entity_id: 'e1', entity_type: 'hashtag', name: '#x', mention_count: 5 },
      ],
    });
    const model = new AccountsListReadModel(ds as never, { search: vi.fn() } as never);
    const result = await model.getEntities('a-1');
    expect(result).toHaveLength(1);
    expect(ds.query).toHaveBeenCalled();
  });
});
