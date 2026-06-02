import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../../../../../infrastructure/src/database/database.module';
import { CacheModule } from '@dissipate/common/cache/cache.module';
import { RedisModule } from '@dissipate/common/redis/redis.module';
import { HealthModule } from '@dissipate/common/health/health.module';
import { RabbitmqModule } from '@dissipate/common/rabbitmq/rabbitmq.module';

@Global()
@Module({
  imports: [
    DatabaseModule,
    CacheModule.forRoot(),
    RedisModule,
    HealthModule,
    RabbitmqModule,
  ],
  exports: [RabbitmqModule],
})
export class InfrastructureModule {}
