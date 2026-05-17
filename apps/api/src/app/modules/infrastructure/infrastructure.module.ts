import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { DRIZZLE_CONNECTION, REDIS_CONNECTION } from '../../../../../infrastructure/database/tokens';

@Global()
@Module({
  imports: [
    RabbitMQModule.forRootAsync({
      useFactory: (cfg: ConfigService) => ({
        exchanges: [
          { name: 'ingest.raw',   type: 'topic', options: { durable: true } },
          { name: 'ingest.valid', type: 'topic', options: { durable: true } },
        ],
        uri: cfg.get<string>('RABBITMQ_URL')!,
        connectionInitOptions: { wait: false },
      }),
      inject: [ConfigService],
    }),
  ],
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
  ],
  exports: [DRIZZLE_CONNECTION, REDIS_CONNECTION, RabbitMQModule],
})
export class InfrastructureModule {}
