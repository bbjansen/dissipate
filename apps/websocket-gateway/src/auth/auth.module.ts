import { Module } from '@nestjs/common';
import { ApiKeyResolver, ApiKeyResolverOptions } from './api-key.resolver';
import { AuthHandshakeGuard } from './auth-handshake.guard';
import { DrizzleDbService } from '../db/drizzle-db.service';

export const DB_URL_TOKEN = 'DATABASE_URL';
export const REDIS_URL_TOKEN = 'REDIS_URL';
export const API_KEY_CACHE_TTL_MS_TOKEN = 'API_KEY_CACHE_TTL_MS';
export const API_KEY_CACHE_MAX_SIZE_TOKEN = 'API_KEY_CACHE_MAX_SIZE';

@Module({
  providers: [
    DrizzleDbService,
    {
      provide: ApiKeyResolver,
      useFactory: (
        databaseUrl: string,
        redisUrl: string,
        cacheTtlMs: number,
        cacheMaxSize: number,
        db: DrizzleDbService,
      ): ApiKeyResolver => {
        db.setDatabaseUrl(databaseUrl);
        const options: ApiKeyResolverOptions = {
          databaseUrl,
          redisUrl,
          cacheTtlMs,
          cacheMaxSize,
        };
        return new ApiKeyResolver(options, db);
      },
      inject: [
        DB_URL_TOKEN,
        REDIS_URL_TOKEN,
        API_KEY_CACHE_TTL_MS_TOKEN,
        API_KEY_CACHE_MAX_SIZE_TOKEN,
        DrizzleDbService,
      ],
    },
    AuthHandshakeGuard,
  ],
  exports: [ApiKeyResolver, AuthHandshakeGuard],
})
export class AuthModule {}
