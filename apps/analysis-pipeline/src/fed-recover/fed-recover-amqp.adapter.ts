import { Injectable, Logger } from '@nestjs/common';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import type { FedRecoverAmqp } from './fed-recover.service';

@Injectable()
export class FedRecoverAmqpAdapter implements FedRecoverAmqp {
  private readonly logger = new Logger(FedRecoverAmqpAdapter.name);

  constructor(private readonly rabbitmq: RabbitmqService) {}

  async publish(exchange: string, routingKey: string, payload: unknown): Promise<void> {
    await this.rabbitmq.publishToExchange(exchange, routingKey, payload);
    this.logger.log(`Published to ${exchange}/${routingKey}`);
  }
}
