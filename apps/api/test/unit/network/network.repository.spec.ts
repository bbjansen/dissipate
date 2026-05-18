import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NetworkRepository } from '../../../src/app/modules/network/network.repository';

describe('NetworkRepository', () => {
  let repo: NetworkRepository;

  describe('getGraph', () => {
    it('returns empty graph when no edges match', async () => {
      const chain: any = {};
      chain.select = vi.fn().mockReturnValue(chain);
      chain.from = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.limit = vi.fn().mockResolvedValue([]);

      const mockDb = { select: chain.select } as any;
      repo = new NetworkRepository(mockDb);

      const result = await repo.getGraph({ min_weight: 0.9, hours: 1, limit: 100 });

      expect(result).toEqual({ nodes: [], edges: [] });
    });

    it('fetches nodes for all unique author IDs from edges', async () => {
      const edgeRows = [
        { edge_id: 'e1', source_author_id: 'user1', target_author_id: 'user2', weight: 0.8 },
        { edge_id: 'e2', source_author_id: 'user2', target_author_id: 'user3', weight: 0.7 },
      ];
      const nodeRows = [
        { account_id: 'a1', platform_author_id: 'user1' },
        { account_id: 'a2', platform_author_id: 'user2' },
        { account_id: 'a3', platform_author_id: 'user3' },
      ];

      let callCount = 0;
      const chain: any = {};
      chain.select = vi.fn().mockReturnValue(chain);
      chain.from = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // edges query chain continues to .limit()
          return chain;
        }
        // accounts query resolves directly from .where()
        return Promise.resolve(nodeRows);
      });
      chain.limit = vi.fn().mockResolvedValue(edgeRows);

      const mockDb = { select: chain.select } as any;
      repo = new NetworkRepository(mockDb);

      const result = await repo.getGraph({ min_weight: 0.5, hours: 24, limit: 500 });

      expect(result.edges).toEqual(edgeRows);
      expect(result.nodes).toEqual(nodeRows);
    });

    it('caps limit at 2000', async () => {
      const chain: any = {};
      chain.select = vi.fn().mockReturnValue(chain);
      chain.from = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.limit = vi.fn().mockResolvedValue([]);

      const mockDb = { select: chain.select } as any;
      repo = new NetworkRepository(mockDb);

      await repo.getGraph({ min_weight: 0.1, hours: 48, limit: 5000 });

      expect(chain.limit).toHaveBeenCalledWith(2000);
    });
  });
});
