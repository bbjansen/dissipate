import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '../../../infrastructure/database/tokens';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_AUTH_CONNECTION,
      useFactory: (cfg: ConfigService) =>
        new Redis(cfg.get<string>('REDIS_AUTH_URL') ?? cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
  ],
  exports: [REDIS_AUTH_CONNECTION],
})
export class AuthRedisModule {}
