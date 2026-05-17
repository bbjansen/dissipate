import { Module } from '@nestjs/common';
import { GatewayModule } from '../gateway/gateway.module';
import { AlertConsumer } from './alert-consumer';
import { AlertMessageParser } from './alert-message.parser';

@Module({
  imports: [GatewayModule],
  providers: [AlertConsumer, AlertMessageParser],
})
export class RabbitMQConsumerModule {}
