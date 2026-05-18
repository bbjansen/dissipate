import { Module, DynamicModule, Global } from '@nestjs/common';
import { CacheModule as NestCacheModule } from '@nestjs/cache-manager';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CacheService } from './cache.service';

export interface CacheModuleOptions {
  useFactory: (...args: any[]) => any | Promise<any>;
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
          useFactory: async (cfg: ConfigService) => {
            const redisUrl = cfg.get<string>('REDIS_URL');
            if (!redisUrl) {
              return { ttl: 300_000 };
            }
            const { redisStore } = await import('cache-manager-redis-yet');
            return {
              store: await redisStore({ url: redisUrl }),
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
