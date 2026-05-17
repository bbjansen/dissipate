import { Module } from '@nestjs/common';
import { RedisAdapterModule } from './redis-adapter/redis-adapter.module';
import { GatewayModule } from './gateway/gateway.module';
import { RabbitMQConsumerModule } from './rabbitmq-consumer/rabbitmq-consumer.module';

@Module({
  imports: [RedisAdapterModule, GatewayModule, RabbitMQConsumerModule],
})
export class AppModule {}
