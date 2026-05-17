import { Injectable } from '@nestjs/common';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { IngestRawMessage } from '../../../../../../../libs/queues/src/schemas/ingest-raw.message';
import { IngestValidMessage } from '../../../../../../../libs/queues/src/schemas/ingest-valid.message';

@Injectable()
export class ObservationPublisher {
  // AmqpConnection is provided directly by @golevelup/nestjs-rabbitmq — no custom token needed
  constructor(private readonly amqp: AmqpConnection) {}

  async publishToIngestRaw(message: IngestRawMessage): Promise<void> {
    const routingKey = `${message.platform}.${message.tier}`;
    await this.amqp.publish(EXCHANGE.INGEST_RAW, routingKey, message, { persistent: true });
  }

  async publishToIngestValid(message: IngestValidMessage): Promise<void> {
    const routingKey = `${message.platform}.tier2`;
    await this.amqp.publish(EXCHANGE.INGEST_VALID, routingKey, message, { persistent: true });
  }
}
