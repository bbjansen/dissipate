import { Injectable } from '@nestjs/common';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { DeletionEventMessage } from '../../../../../../../libs/queues/src/schemas/deletion-event.message';

@Injectable()
export class DeletionPublisher {
  // AmqpConnection is provided directly by @golevelup/nestjs-rabbitmq — no custom token needed
  constructor(private readonly amqp: AmqpConnection) {}

  async publish(message: DeletionEventMessage): Promise<void> {
    await this.amqp.publish(EXCHANGE.INGEST_RAW, 'system.gdpr_deletion', message, { persistent: true });
  }
}
