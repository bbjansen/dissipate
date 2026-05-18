import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AccountsRepository } from '../../../src/app/modules/accounts/accounts.repository';

function createMockDb() {
  const chain: any = {};
  chain.select = vi.fn().mockReturnValue(chain);
  chain.from = vi.fn().mockReturnValue(chain);
  chain.where = vi.fn().mockReturnValue(chain);
  chain.orderBy = vi.fn().mockReturnValue(chain);
  chain.limit = vi.fn().mockReturnValue(chain);
  chain.offset = vi.fn().mockImplementation(() => chain._offsetResult ?? []);
  chain.then = undefined;

  return { chain, db: { select: chain.select } as any };
}

describe('AccountsRepository', () => {
  let repo: AccountsRepository;
  let mockDb: any;

  beforeEach(() => {
    vi.clearAllMocks();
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
