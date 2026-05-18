import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CacheService } from '../../../../../libs/common/cache/cache.service';

describe('CacheService', () => {
  let service: CacheService;
  const mockCacheManager = {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    store: { keys: vi.fn() },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        CacheService,
        { provide: CACHE_MANAGER, useValue: mockCacheManager },
      ],
    }).compile();
    service = module.get(CacheService);
  });

  describe('get', () => {
    it('should return cached value when present', async () => {
      mockCacheManager.get.mockResolvedValueOnce({ id: '1', name: 'test' });
      const result = await service.get<{ id: string; name: string }>('key:1');
      expect(result).toEqual({ id: '1', name: 'test' });
      expect(mockCacheManager.get).toHaveBeenCalledWith('key:1');
    });

    it('should return undefined on cache miss', async () => {
      mockCacheManager.get.mockResolvedValueOnce(undefined);
      const result = await service.get('key:missing');
      expect(result).toBeUndefined();
    });

    it('should return undefined and log on error', async () => {
      mockCacheManager.get.mockRejectedValueOnce(new Error('Redis down'));
      const result = await service.get('key:broken');
      expect(result).toBeUndefined();
    });
  });

  describe('set', () => {
    it('should set value with TTL', async () => {
      mockCacheManager.set.mockResolvedValueOnce(undefined);
      await service.set('key:1', { data: 'test' }, 60_000);
      expect(mockCacheManager.set).toHaveBeenCalledWith('key:1', { data: 'test' }, 60_000);
    });

    it('should not throw on error', async () => {
      mockCacheManager.set.mockRejectedValueOnce(new Error('Redis down'));
      await expect(service.set('key:1', 'val')).resolves.not.toThrow();
    });
  });

  describe('del', () => {
    it('should delete key', async () => {
      mockCacheManager.del.mockResolvedValueOnce(undefined);
      await service.del('key:1');
      expect(mockCacheManager.del).toHaveBeenCalledWith('key:1');
    });
  });

  describe('getOrSet', () => {
    it('should return cached value without calling factory', async () => {
      mockCacheManager.get.mockResolvedValueOnce('cached-value');
      const factory = vi.fn();
      const result = await service.getOrSet('key:1', 60_000, factory);
      expect(result).toBe('cached-value');
      expect(factory).not.toHaveBeenCalled();
    });

    it('should call factory and cache result on miss', async () => {
      mockCacheManager.get.mockResolvedValueOnce(undefined);
      mockCacheManager.set.mockResolvedValueOnce(undefined);
      const factory = vi.fn().mockResolvedValueOnce('fresh-value');
      const result = await service.getOrSet('key:1', 60_000, factory);
      expect(result).toBe('fresh-value');
      expect(factory).toHaveBeenCalledTimes(1);
      expect(mockCacheManager.set).toHaveBeenCalledWith('key:1', 'fresh-value', 60_000);
    });

    it('should return factory result even if cache set fails', async () => {
      mockCacheManager.get.mockResolvedValueOnce(undefined);
      mockCacheManager.set.mockRejectedValueOnce(new Error('Redis down'));
      const factory = vi.fn().mockResolvedValueOnce('value');
      const result = await service.getOrSet('key:1', 60_000, factory);
      expect(result).toBe('value');
    });
  });
});
