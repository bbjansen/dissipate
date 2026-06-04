import { Module, DynamicModule, Global } from '@nestjs/common';
import { CacheModule as NestCacheModule, type CacheManagerOptions } from '@nestjs/cache-manager';
import { ConfigModule, ConfigService } from '@nestjs/config';
import KeyvRedis from '@keyv/redis';
import { CacheService } from './cache.service';

export interface CacheModuleOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- DynamicModule factory signature is variadic by Nest design.
  useFactory: (...args: any[]) => any | Promise<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- inject tokens are heterogeneous (class | symbol | string); Nest DI sees them as `any`.
  inject?: any[];
}

@Global()
@Module({})
export class CacheModule {
  /**
   * Register with custom factory (for testing or custom config).
   */
  static register(options: CacheModuleOptions): DynamicModule {
    return {
      module: CacheModule,
      global: true,
      imports: [
        NestCacheModule.registerAsync({
          isGlobal: true,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        }),
      ],
      providers: [CacheService],
      exports: [NestCacheModule, CacheService],
    };
  }

  /**
   * Production registration with Redis store via ConfigService.
   * Expects REDIS_URL in environment.
   *
   * Migrated to @nestjs/cache-manager v3 (Keyv-based stores) per Nest 11
   * migration guide. Replaces cache-manager-redis-yet redisStore() with
   * @keyv/redis KeyvRedis. TTL semantics stay in milliseconds.
   */
  static forRoot(): DynamicModule {
    return {
      module: CacheModule,
      global: true,
      imports: [
        ConfigModule,
        NestCacheModule.registerAsync({
          isGlobal: true,
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (cfg: ConfigService): CacheManagerOptions => {
            const redisUrl = cfg.get<string>('REDIS_URL');
            if (!redisUrl) {
              return { ttl: 300_000 };
            }
            return {
              stores: [new KeyvRedis(redisUrl)],
              ttl: cfg.get<number>('CACHE_DEFAULT_TTL', 300) * 1000,
            };
          },
        }),
      ],
      providers: [CacheService],
      exports: [NestCacheModule, CacheService],
    };
  }
}
