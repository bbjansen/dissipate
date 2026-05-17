import { Module, Global } from '@nestjs/common';
import { buildRedisAdapter } from './redis-adapter.factory';

export const REDIS_ADAPTER_FACTORY = Symbol('REDIS_ADAPTER_FACTORY');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_ADAPTER_FACTORY,
      useValue: buildRedisAdapter,
    },
  ],
  exports: [REDIS_ADAPTER_FACTORY],
})
export class RedisAdapterModule {}
