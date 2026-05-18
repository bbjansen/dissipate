import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { DrizzleModule } from '../../../../../../libs/common/database/drizzle.module';
import { CacheModule } from '../../../../../../libs/common/cache/cache.module';
import { AuthRedisModule } from '../../../../../../libs/common/auth/auth-redis.module';
import { HealthModule } from '../../../../../../libs/common/health/health.module';
import { RabbitmqModule } from '../../../../../../libs/common/rabbitmq/rabbitmq.module';
import { REDIS_RATELIMIT_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Global()
@Module({
  imports: [
    DrizzleModule.forRoot({
      useFactory: (cfg: ConfigService) => {
        const pool = new Pool({ connectionString: cfg.get<string>('DATABASE_URL') });
        return drizzle(pool);
      },
      inject: [ConfigService],
    }),
    CacheModule.forRoot(),
    AuthRedisModule,
    HealthModule,
    RabbitmqModule,
  ],
  providers: [
    {
      provide: REDIS_RATELIMIT_CONNECTION,
      useFactory: (cfg: ConfigService) => new Redis(cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
  ],
  exports: [REDIS_RATELIMIT_CONNECTION, RabbitmqModule],
})
export class InfrastructureModule {}
