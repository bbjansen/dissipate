import { Module } from '@nestjs/common';
import { ApiKeyResolver, ApiKeyResolverOptions } from './api-key.resolver';
import { AuthHandshakeGuard } from './auth-handshake.guard';
import { PostgresDbService } from '../db/postgres-db.service';
import { loadAndValidateConfig } from '../config/gateway.config';

@Module({
  providers: [
    PostgresDbService,
    {
      provide: ApiKeyResolver,
      useFactory: (db: PostgresDbService): ApiKeyResolver => {
        const config = loadAndValidateConfig();
        const options: ApiKeyResolverOptions = {
          databaseUrl: config.DATABASE_URL,
          redisUrl: config.REDIS_URL,
          cacheTtlMs: config.API_KEY_CACHE_TTL_MS,
          cacheMaxSize: config.API_KEY_CACHE_MAX_SIZE,
        };
        return new ApiKeyResolver(options, db);
      },
      inject: [PostgresDbService],
    },
    AuthHandshakeGuard,
  ],
  exports: [ApiKeyResolver, AuthHandshakeGuard],
})
export class AuthModule {}
