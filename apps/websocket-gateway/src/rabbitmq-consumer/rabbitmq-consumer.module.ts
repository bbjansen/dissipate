import { Module } from '@nestjs/common';
import { GatewayModule } from '../gateway/gateway.module';
import { AlertConsumer } from './alert-consumer';
import { AlertMessageParser } from './alert-message.parser';

@Module({
  imports: [GatewayModule],
  // AlertConsumer must be in controllers (not providers) so NestJS microservices
  // module scans it for @EventPattern/@MessagePattern decorated handler methods.
  controllers: [AlertConsumer],
  providers: [AlertMessageParser],
})
export class RabbitMQConsumerModule {}
