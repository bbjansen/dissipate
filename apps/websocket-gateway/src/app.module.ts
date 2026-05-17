import { Module } from '@nestjs/common';
import { RedisAdapterModule } from './redis-adapter/redis-adapter.module';

@Module({
  imports: [RedisAdapterModule],
})
export class AppModule {}
