import { Injectable } from '@nestjs/common';
import { RabbitmqService } from '../../../../../../../libs/common/rabbitmq/rabbitmq.service';
import { EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { DeletionEventMessage } from '../../../../../../../libs/queues/src/schemas/deletion-event.message';

@Injectable()
export class DeletionPublisher {
  constructor(private readonly rabbitmq: RabbitmqService) {}

  async publish(message: DeletionEventMessage): Promise<void> {
    await this.rabbitmq.publishToExchange(EXCHANGE.DELETION, 'system.gdpr_deletion', message);
  }
}
