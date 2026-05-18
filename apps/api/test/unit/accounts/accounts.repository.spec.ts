import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AccountsRepository } from '../../../src/app/modules/accounts/accounts.repository';

describe('AccountsRepository', () => {
  let repo: AccountsRepository;
  let mockDb: any;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('findAll', () => {
    function buildFindAllDb() {
      let selectCallCount = 0;
      const dataChain: any = {};
      const countChain: any = {};

      countChain.from = vi.fn().mockReturnValue(countChain);
      countChain.where = vi.fn().mockResolvedValue([{ count: 0 }]);

      dataChain.select = vi.fn().mockImplementation(() => {
        selectCallCount++;
        return selectCallCount >= 2 ? countChain : dataChain;
      });
      dataChain.from = vi.fn().mockReturnValue(dataChain);
      dataChain.where = vi.fn().mockReturnValue(dataChain);
      dataChain.orderBy = vi.fn().mockReturnValue(dataChain);
      dataChain.limit = vi.fn().mockReturnValue(dataChain);
      dataChain.offset = vi.fn().mockResolvedValue([]);

      return { db: { select: dataChain.select } as any, dataChain, countChain };
    }

    it('applies platform filter when provided', async () => {
      const { db, dataChain } = buildFindAllDb();
      repo = new AccountsRepository(db);

      const result = await repo.findAll({ platform: 'x_twitter' });

      expect(dataChain.where).toHaveBeenCalled();
      expect(result).toEqual({ data: [], meta: { total: 0, page: 1, limit: 25 } });
    });

    it('applies min_coordination_score filter when provided', async () => {
      const { db, dataChain } = buildFindAllDb();
      repo = new AccountsRepository(db);

      const result = await repo.findAll({ min_coordination_score: 0.5 });

      expect(dataChain.where).toHaveBeenCalled();
      expect(result).toEqual({ data: [], meta: { total: 0, page: 1, limit: 25 } });
    });
  });

  describe('findById', () => {
    it('returns account when found', async () => {
      const account = { account_id: 'a1', platform_author_id: 'user1' };
      const selectChain: any = {};
      selectChain.select = vi.fn().mockReturnValue(selectChain);
      selectChain.from = vi.fn().mockReturnValue(selectChain);
      selectChain.where = vi.fn().mockReturnValue(selectChain);
      selectChain.limit = vi.fn().mockResolvedValue([account]);

      mockDb = { select: selectChain.select };
      repo = new AccountsRepository(mockDb);

      const result = await repo.findById('user1');
      expect(result).toEqual(account);
    });

    it('returns null when not found', async () => {
      const selectChain: any = {};
      selectChain.select = vi.fn().mockReturnValue(selectChain);
      selectChain.from = vi.fn().mockReturnValue(selectChain);
      selectChain.where = vi.fn().mockReturnValue(selectChain);
      selectChain.limit = vi.fn().mockResolvedValue([]);

      mockDb = { select: selectChain.select };
      repo = new AccountsRepository(mockDb);

      const result = await repo.findById('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('getEdges', () => {
    it('returns edge list limited to 100', async () => {
      const edgeList = [{ edge_id: 'e1', source_author_id: 'user1', target_author_id: 'user2' }];
      const chain: any = {};
      chain.select = vi.fn().mockReturnValue(chain);
      chain.from = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.orderBy = vi.fn().mockReturnValue(chain);
      chain.limit = vi.fn().mockResolvedValue(edgeList);

      mockDb = { select: chain.select };
      repo = new AccountsRepository(mockDb);

      const result = await repo.getEdges('user1');
      expect(result).toEqual(edgeList);
      expect(chain.limit).toHaveBeenCalledWith(100);
    });
  });

  describe('getScoreHistory', () => {
    it('returns score snapshots limited to 200', async () => {
      const history = [{ automation_score: 0.8, coordination_score: 0.3 }];
      const chain: any = {};
      chain.select = vi.fn().mockReturnValue(chain);
      chain.from = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.orderBy = vi.fn().mockReturnValue(chain);
      chain.limit = vi.fn().mockResolvedValue(history);

      mockDb = { select: chain.select };
      repo = new AccountsRepository(mockDb);

      const result = await repo.getScoreHistory('user1');
      expect(result).toEqual(history);
      expect(chain.limit).toHaveBeenCalledWith(200);
    });
  });
});
