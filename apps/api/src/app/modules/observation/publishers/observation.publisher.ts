import { Injectable } from '@nestjs/common';
import { RabbitmqService } from '../../../../../../../libs/common/rabbitmq/rabbitmq.service';
import { EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { IngestRawMessage } from '../../../../../../../libs/queues/src/schemas/ingest-raw.message';
import { IngestValidMessage } from '../../../../../../../libs/queues/src/schemas/ingest-valid.message';

@Injectable()
export class ObservationPublisher {
  constructor(private readonly rabbitmq: RabbitmqService) {}

  async publishToIngestRaw(message: IngestRawMessage): Promise<void> {
    const routingKey = `${message.platform}.${message.tier}`;
    await this.rabbitmq.publishToExchange(EXCHANGE.INGEST_RAW, routingKey, message);
  }

  async publishToIngestValid(message: IngestValidMessage): Promise<void> {
    const routingKey = `${message.platform}.${message.tier}`;
    await this.rabbitmq.publishToExchange(EXCHANGE.INGEST_VALID, routingKey, message);
  }
}
