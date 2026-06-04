import { Injectable } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { EXCHANGE } from '@dissipate/persistence/database/tokens';
import { DeletionEventMessage } from '../../../../../../../libs/queues/src/schemas/deletion-event.message';

@Injectable()
export class DeletionPublisher {
  constructor(private readonly rabbitmq: RabbitmqPublisher) {}

  async publish(message: DeletionEventMessage): Promise<void> {
    await this.rabbitmq.publishToExchange(EXCHANGE.DELETION, 'system.gdpr_deletion', message);
  }
}
