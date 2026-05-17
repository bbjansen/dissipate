import { Module } from '@nestjs/common';
import { RedisAdapterModule } from './redis-adapter/redis-adapter.module';
import { GatewayModule } from './gateway/gateway.module';

@Module({
  imports: [RedisAdapterModule, GatewayModule],
})
export class AppModule {}
