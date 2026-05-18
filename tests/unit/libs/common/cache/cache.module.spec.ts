import { describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CacheModule } from '../../../../../libs/common/cache/cache.module';

describe('CacheModule', () => {
  it('should provide CACHE_MANAGER', async () => {
    const module = await Test.createTestingModule({
      imports: [
        CacheModule.register({
          useFactory: () => ({
            ttl: 300_000,
          }),
          inject: [],
        }),
      ],
    }).compile();

    const cacheManager = module.get(CACHE_MANAGER);
    expect(cacheManager).toBeDefined();
    expect(cacheManager.get).toBeDefined();
    expect(cacheManager.set).toBeDefined();
  });
});
