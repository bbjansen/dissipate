import { Global, Module } from '@nestjs/common';
import { DrizzleModule } from '../../../../../../libs/common/database/drizzle.module';
import { CacheModule } from '../../../../../../libs/common/cache/cache.module';
import { RedisModule } from '../../../../../../libs/common/redis/redis.module';
import { HealthModule } from '../../../../../../libs/common/health/health.module';
import { RabbitmqModule } from '../../../../../../libs/common/rabbitmq/rabbitmq.module';

@Global()
@Module({
  imports: [
    DrizzleModule.forRoot(),
    CacheModule.forRoot(),
    RedisModule,
    HealthModule,
    RabbitmqModule,
  ],
  exports: [RabbitmqModule],
})
export class InfrastructureModule {}
