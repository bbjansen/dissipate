import { Module } from '@nestjs/common';
import { ApiKeyResolver, ApiKeyResolverOptions } from './api-key.resolver';
import { AuthHandshakeGuard } from './auth-handshake.guard';
import { DrizzleDbService } from '../db/drizzle-db.service';
import { loadAndValidateConfig } from '../config/gateway.config';

@Module({
  providers: [
    DrizzleDbService,
    {
      provide: ApiKeyResolver,
      useFactory: (db: DrizzleDbService): ApiKeyResolver => {
        const config = loadAndValidateConfig();
        db.setDatabaseUrl(config.DATABASE_URL);
        const options: ApiKeyResolverOptions = {
          databaseUrl: config.DATABASE_URL,
          redisUrl: config.REDIS_URL,
          cacheTtlMs: config.API_KEY_CACHE_TTL_MS,
          cacheMaxSize: config.API_KEY_CACHE_MAX_SIZE,
        };
        return new ApiKeyResolver(options, db);
      },
      inject: [DrizzleDbService],
    },
    AuthHandshakeGuard,
  ],
  exports: [ApiKeyResolver, AuthHandshakeGuard],
})
export class AuthModule {}
