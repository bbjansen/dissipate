import { describe, it, expect, vi, beforeEach } from 'vitest';
import { XAuthRepository } from '../../../src/app/modules/x-auth/x-auth.repository';

describe('XAuthRepository', () => {
  let repo: XAuthRepository;
  let mockDb: any;

  function buildSelectChain(result: any[] = []) {
    const chain: any = {};
    chain.select = vi.fn().mockReturnValue(chain);
    chain.from = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockReturnValue(chain);
    chain.limit = vi.fn().mockResolvedValue(result);
    return chain;
  }

  function buildUpdateChain(result: any[] = []) {
    const chain: any = {};
    chain.update = vi.fn().mockReturnValue(chain);
    chain.set = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockReturnValue(chain);
    chain.returning = vi.fn().mockResolvedValue(result);
    return chain;
  }

  function buildInsertChain(result: any[] = []) {
    const chain: any = {};
    chain.insert = vi.fn().mockReturnValue(chain);
    chain.values = vi.fn().mockReturnValue(chain);
    chain.returning = vi.fn().mockResolvedValue(result);
    return chain;
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('findByXUserId', () => {
    it('returns user when found', async () => {
      const user = { id: 'u1', x_user_id: 'x123', x_handle: 'testuser' };
      const chain = buildSelectChain([user]);
      mockDb = { select: chain.select };
      repo = new XAuthRepository(mockDb);

      const result = await repo.findByXUserId('x123');
      expect(result).toEqual(user);
      expect(chain.from).toHaveBeenCalled();
      expect(chain.where).toHaveBeenCalled();
      expect(chain.limit).toHaveBeenCalledWith(1);
    });

    it('returns null when not found', async () => {
      const chain = buildSelectChain([]);
      mockDb = { select: chain.select };
      repo = new XAuthRepository(mockDb);

      const result = await repo.findByXUserId('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('returns user when found', async () => {
      const user = { id: 'u1', x_user_id: 'x123', x_handle: 'testuser' };
      const chain = buildSelectChain([user]);
      mockDb = { select: chain.select };
      repo = new XAuthRepository(mockDb);

      const result = await repo.findById('u1');
      expect(result).toEqual(user);
    });

    it('returns null when not found', async () => {
      const chain = buildSelectChain([]);
      mockDb = { select: chain.select };
      repo = new XAuthRepository(mockDb);

      const result = await repo.findById('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('upsertByXUserId', () => {
    const baseData = {
      x_user_id: 'x123',
      x_handle: 'testuser',
      x_display_name: 'Test User',
      x_tokens_encrypted: 'encrypted-tokens',
    };

    it('inserts new user when not found', async () => {
      const inserted = { id: 'u1', ...baseData };
      const selectChain = buildSelectChain([]);
      const insertChain = buildInsertChain([inserted]);

      mockDb = {
        select: selectChain.select,
        insert: insertChain.insert,
      };
      repo = new XAuthRepository(mockDb);

      const result = await repo.upsertByXUserId(baseData);
      expect(result).toEqual(inserted);
      expect(insertChain.values).toHaveBeenCalledWith(baseData);
    });

    it('updates existing user when found', async () => {
      const existing = { id: 'u1', ...baseData };
      const updated = { ...existing, x_display_name: 'Updated Name' };
      const selectChain = buildSelectChain([existing]);
      const updateChain = buildUpdateChain([updated]);

      mockDb = {
        select: selectChain.select,
        update: updateChain.update,
      };
      repo = new XAuthRepository(mockDb);

      const result = await repo.upsertByXUserId({ ...baseData, x_display_name: 'Updated Name' });
      expect(result).toEqual(updated);
      expect(updateChain.set).toHaveBeenCalled();
    });
  });

  describe('updatePreferences', () => {
    it('updates preferences and returns user', async () => {
      const updated = { id: 'u1', x_user_id: 'x123', preferences: { theme: 'dark' } };
      const chain = buildUpdateChain([updated]);
      mockDb = { update: chain.update };
      repo = new XAuthRepository(mockDb);

      const result = await repo.updatePreferences('u1', { theme: 'dark' });
      expect(result).toEqual(updated);
      expect(chain.set).toHaveBeenCalled();
    });

    it('returns null when user not found', async () => {
      const chain = buildUpdateChain([]);
      mockDb = { update: chain.update };
      repo = new XAuthRepository(mockDb);

      const result = await repo.updatePreferences('nonexistent', { theme: 'dark' });
      expect(result).toBeNull();
    });
  });

  describe('registerCollector', () => {
    it('updates collector fields and returns user', async () => {
      const updated = {
        id: 'u1',
        x_user_id: 'x123',
        collector_key_hash: 'hash123',
        collector_tier: 1,
      };
      const chain = buildUpdateChain([updated]);
      mockDb = { update: chain.update };
      repo = new XAuthRepository(mockDb);

      const result = await repo.registerCollector('u1', 'hash123');
      expect(result).toEqual(updated);
      expect(chain.set).toHaveBeenCalled();
    });

    it('returns null when user not found', async () => {
      const chain = buildUpdateChain([]);
      mockDb = { update: chain.update };
      repo = new XAuthRepository(mockDb);

      const result = await repo.registerCollector('nonexistent', 'hash123');
      expect(result).toBeNull();
    });
  });
});
