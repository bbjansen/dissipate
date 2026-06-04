import { beforeEach, describe, expect, it, vi } from 'vitest';
import { XAuthRepository } from '../../../src/app/modules/x-auth/x-auth.repository';

/**
 * TypeORM-mock spec for XAuthRepository, re-authored as part of sub-project D
 * §11.6. The pre-refactor spec mocked the Drizzle chainable API and was
 * architecturally incompatible with the TypeORM `Repository` surface
 * introduced by sub-project B. Test cases mirror the deleted spec's
 * coverage (findByXUserId, findById, upsertByXUserId, updatePreferences,
 * registerCollector) plus an additional `findTier2PlusUsers` case for the
 * tier-gated sync path.
 */

interface MockTypeOrmRepo {
  findOne: ReturnType<typeof vi.fn>;
  find: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  createQueryBuilder: ReturnType<typeof vi.fn>;
}

function buildRepo() {
  const insertChain = {
    insert: vi.fn().mockReturnThis(),
    into: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    orUpdate: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue({ identifiers: [] }),
  };

  const users: MockTypeOrmRepo = {
    findOne: vi.fn(),
    find: vi.fn(),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    save: vi.fn(),
    create: vi.fn((d: unknown) => d),
    createQueryBuilder: vi.fn(() => insertChain),
  };

  const collectors: MockTypeOrmRepo = {
    findOne: vi.fn(),
    find: vi.fn(),
    update: vi.fn(),
    save: vi.fn().mockResolvedValue({ collector_id: 'col-1' }),
    create: vi.fn((d: unknown) => d),
    createQueryBuilder: vi.fn(() => insertChain),
  };

  return { users, collectors, insertChain };
}

describe('XAuthRepository (TypeORM)', () => {
  let mocks: ReturnType<typeof buildRepo>;
  let repo: XAuthRepository;

  beforeEach(() => {
    mocks = buildRepo();
    repo = new XAuthRepository(mocks.users as never, mocks.collectors as never);
  });

  describe('findByXUserId', () => {
    it('returns user when found', async () => {
      const user = { id: 'u1', x_user_id: 'x123', x_handle: 'testuser' };
      mocks.users.findOne.mockResolvedValue(user);
      const result = await repo.findByXUserId('x123');
      expect(result).toEqual(user);
      expect(mocks.users.findOne).toHaveBeenCalledWith({ where: { x_user_id: 'x123' } });
    });

    it('returns null when not found', async () => {
      mocks.users.findOne.mockResolvedValue(null);
      const result = await repo.findByXUserId('missing');
      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('returns user when found', async () => {
      const user = { id: 'u1', x_user_id: 'x123' };
      mocks.users.findOne.mockResolvedValue(user);
      const result = await repo.findById('u1');
      expect(result).toEqual(user);
      expect(mocks.users.findOne).toHaveBeenCalledWith({ where: { id: 'u1' } });
    });

    it('returns null when not found', async () => {
      mocks.users.findOne.mockResolvedValue(null);
      const result = await repo.findById('missing');
      expect(result).toBeNull();
    });
  });

  describe('upsertByXUserId', () => {
    it('inserts via ON CONFLICT and returns the persisted row', async () => {
      const finalUser = { id: 'u1', x_user_id: 'x123', x_handle: 'me' };
      mocks.users.findOne.mockResolvedValue(finalUser);

      const result = await repo.upsertByXUserId({
        x_user_id: 'x123',
        x_handle: 'me',
        x_tokens_encrypted: 'enc',
      });

      expect(result).toEqual(finalUser);
      expect(mocks.insertChain.insert).toHaveBeenCalled();
      expect(mocks.insertChain.values).toHaveBeenCalled();
      expect(mocks.insertChain.orUpdate).toHaveBeenCalled();
      expect(mocks.insertChain.execute).toHaveBeenCalled();
    });
  });

  describe('updatePreferences', () => {
    it('updates preferences and returns the refreshed user', async () => {
      const updated = { id: 'u1', x_user_id: 'x123', preferences: { theme: 'dark' } };
      mocks.users.findOne.mockResolvedValue(updated);

      const result = await repo.updatePreferences('u1', { theme: 'dark' });
      expect(result).toEqual(updated);
      expect(mocks.users.update).toHaveBeenCalledWith(
        { id: 'u1' },
        expect.objectContaining({ preferences: { theme: 'dark' } })
      );
    });

    it('returns null when user not found', async () => {
      mocks.users.findOne.mockResolvedValue(null);
      const result = await repo.updatePreferences('missing', {});
      expect(result).toBeNull();
    });
  });

  describe('registerCollector', () => {
    it('creates a collector and stamps the user with collector_id + tier=1', async () => {
      const user = { id: 'u1', x_user_id: 'x123', x_handle: 'me' };
      const userWithCollector = { ...user, collector_id: 'col-1', collector_tier: 1 };
      mocks.users.findOne
        .mockResolvedValueOnce(user) // pre-update lookup
        .mockResolvedValueOnce(userWithCollector); // post-update lookup

      const result = await repo.registerCollector('u1', 'lookup-hash');

      expect(result).toEqual(userWithCollector);
      expect(mocks.collectors.save).toHaveBeenCalled();
      expect(mocks.users.update).toHaveBeenCalledWith(
        { id: 'u1' },
        expect.objectContaining({ collector_id: 'col-1', collector_tier: 1 })
      );
    });

    it('returns null when user not found', async () => {
      mocks.users.findOne.mockResolvedValue(null);
      const result = await repo.registerCollector('missing', 'lookup-hash');
      expect(result).toBeNull();
      expect(mocks.collectors.save).not.toHaveBeenCalled();
    });
  });

  describe('findTier2PlusUsers', () => {
    it('queries users with collector_tier >= 2 and no sync error', async () => {
      mocks.users.find.mockResolvedValue([{ id: 'u1' }, { id: 'u2' }]);
      const rows = await repo.findTier2PlusUsers();
      expect(rows).toHaveLength(2);
      expect(mocks.users.find).toHaveBeenCalledTimes(1);
      const where = mocks.users.find.mock.calls[0]![0].where;
      expect(where).toHaveProperty('collector_tier');
      expect(where).toHaveProperty('tweet_sync_error');
      expect(where).toHaveProperty('x_tokens_encrypted');
    });
  });
});
