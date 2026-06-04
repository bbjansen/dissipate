import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import {
  REDIS_AUTH_CONNECTION,
  REDIS_RATELIMIT_CONNECTION,
} from '@dissipate/infrastructure/database/tokens';

export const REDIS_EPHEMERAL = Symbol('REDIS_EPHEMERAL');

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS_EPHEMERAL,
      useFactory: (cfg: ConfigService) => new Redis(cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
    {
      provide: REDIS_AUTH_CONNECTION,
      useFactory: (cfg: ConfigService) =>
        new Redis(cfg.get<string>('REDIS_AUTH_URL') ?? cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
    {
      provide: REDIS_RATELIMIT_CONNECTION,
      useFactory: (cfg: ConfigService) => new Redis(cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
  ],
  exports: [REDIS_EPHEMERAL, REDIS_AUTH_CONNECTION, REDIS_RATELIMIT_CONNECTION],
})
export class RedisModule {}
