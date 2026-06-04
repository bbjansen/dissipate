import { Injectable, Logger } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import type { FedRecoverAmqp } from './fed-recover.service';

@Injectable()
export class FedRecoverAmqpAdapter implements FedRecoverAmqp {
  private readonly logger = new Logger(FedRecoverAmqpAdapter.name);

  constructor(private readonly rabbitmq: RabbitmqPublisher) {}

  async publish(exchange: string, routingKey: string, payload: unknown): Promise<void> {
    await this.rabbitmq.publishToExchange(exchange, routingKey, payload);
    this.logger.log(`Published to ${exchange}/${routingKey}`);
  }
}
