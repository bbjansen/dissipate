import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NetworkRepository } from '../../../src/app/modules/network/network.repository';
import type { DataSource } from 'typeorm';

/**
 * Re-authored for the TypeORM-era NetworkRepository (sub-project B).
 *
 * The pre-refactor spec mocked a Drizzle select().from().where().limit()
 * chain. The current implementation uses
 *   `dataSource.getRepository(Edge).createQueryBuilder('e')...getMany()`
 * for edges and
 *   `dataSource.getRepository(Account).find({ where: { ... } })`
 * for the node lookup. The mocks below model that exact surface.
 */
function buildEdgeQb(rows: unknown[]) {
  const qb = {
    where: vi.fn(),
    andWhere: vi.fn(),
    limit: vi.fn(),
    getMany: vi.fn().mockResolvedValue(rows),
  };
  qb.where.mockReturnValue(qb);
  qb.andWhere.mockReturnValue(qb);
  qb.limit.mockReturnValue(qb);
  return qb;
}

describe('NetworkRepository', () => {
  let edgeRepo: { createQueryBuilder: ReturnType<typeof vi.fn> };
  let accountRepo: { find: ReturnType<typeof vi.fn> };
  let edgeQb: ReturnType<typeof buildEdgeQb>;
  let ds: { getRepository: ReturnType<typeof vi.fn> };
  let repo: NetworkRepository;

  function init(edgeRows: unknown[], nodeRows: unknown[]) {
    edgeQb = buildEdgeQb(edgeRows);
    edgeRepo = { createQueryBuilder: vi.fn().mockReturnValue(edgeQb) };
    accountRepo = { find: vi.fn().mockResolvedValue(nodeRows) };
    ds = {
      getRepository: vi.fn().mockImplementation((target: { name: string }) => {
        // Both Edge and Account are class refs; route by name.
        return target.name === 'Edge' ? edgeRepo : accountRepo;
      }),
    };
    repo = new NetworkRepository(ds as unknown as DataSource);
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getGraph', () => {
    it('returns an empty graph with zero counts when no edges match', async () => {
      init([], []);

      const result = await repo.getGraph({ min_weight: 0.9, hours: 1, limit: 100 });

      expect(result.nodes).toEqual([]);
      expect(result.edges).toEqual([]);
      expect(result.meta).toEqual({ edgeCount: 0, nodeCount: 0, limit: 100, hasMore: false });
      // Account lookup must be short-circuited when there are no edges
      expect(accountRepo.find).not.toHaveBeenCalled();
    });

    it('fetches nodes for every unique author ID appearing in the edge set', async () => {
      const edgeRows = [
        {
          edge_id: 'e1',
          source_platform_author_id: 'user1',
          target_platform_author_id: 'user2',
          weight: 0.8,
        },
        {
          edge_id: 'e2',
          source_platform_author_id: 'user2',
          target_platform_author_id: 'user3',
          weight: 0.7,
        },
      ];
      const nodeRows = [
        { account_id: 'a1', platform_author_id: 'user1' },
        { account_id: 'a2', platform_author_id: 'user2' },
        { account_id: 'a3', platform_author_id: 'user3' },
      ];
      init(edgeRows, nodeRows);

      const result = await repo.getGraph({ min_weight: 0.5, hours: 24, limit: 500 });

      expect(result.edges).toEqual(edgeRows);
      expect(result.nodes).toEqual(nodeRows);
      // The Account lookup must use the deduplicated author-id set.
      const findArg = accountRepo.find.mock.calls[0]?.[0] as
        | { where: { platform_author_id: { _type: string; _value: string[] } } }
        | undefined;
      expect(findArg?.where.platform_author_id._value.sort()).toEqual(['user1', 'user2', 'user3']);
    });

    it('caps the requested limit at 2000 even when the caller asks for more', async () => {
      init([], []);

      await repo.getGraph({ min_weight: 0.1, hours: 48, limit: 5_000 });

      expect(edgeQb.limit).toHaveBeenCalledWith(2_000);
    });
  });
});
