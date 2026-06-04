import { Module, Global, OnModuleDestroy, Logger } from '@nestjs/common';
import { buildRedisAdapter, destroyRedisAdapter } from './redis-adapter.factory';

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
export class RedisAdapterModule implements OnModuleDestroy {
  private readonly logger = new Logger(RedisAdapterModule.name);

  async onModuleDestroy(): Promise<void> {
    this.logger.log({
      event: 'module_destroy',
      message: 'Disconnecting Redis adapter pub/sub clients',
    });
    await destroyRedisAdapter();
  }
}
