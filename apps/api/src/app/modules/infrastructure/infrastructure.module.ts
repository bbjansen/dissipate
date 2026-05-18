import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { RabbitmqModule } from '../../../../../../libs/common/rabbitmq/rabbitmq.module';
import { DRIZZLE_CONNECTION, REDIS_CONNECTION, REDIS_AUTH_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Global()
@Module({
  imports: [RabbitmqModule],
  providers: [
    {
      provide: DRIZZLE_CONNECTION,
      useFactory: (cfg: ConfigService) => {
        const pool = new Pool({ connectionString: cfg.get<string>('DATABASE_URL') });
        return drizzle(pool);
      },
      inject: [ConfigService],
    },
    {
      provide: REDIS_CONNECTION,
      useFactory: (cfg: ConfigService) => new Redis(cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
    {
      provide: REDIS_AUTH_CONNECTION,
      useFactory: (cfg: ConfigService) => new Redis(cfg.get<string>('REDIS_AUTH_URL') ?? cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
  ],
  exports: [DRIZZLE_CONNECTION, REDIS_CONNECTION, REDIS_AUTH_CONNECTION, RabbitmqModule],
})
export class InfrastructureModule {}
