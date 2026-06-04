import { Injectable, Logger } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { EXCHANGE_NAMES } from '../topology/topology.module';
import type { ScorePushGateway } from './alert-publisher.worker';
import type { ScorePushbackDto } from '../common/score-pushback.dto';

@Injectable()
export class ScorePushGatewayAmqp implements ScorePushGateway {
  private readonly logger = new Logger(ScorePushGatewayAmqp.name);

  constructor(private readonly rabbitmq: RabbitmqPublisher) {}

  async emitToRoom(room: string, dto: ScorePushbackDto): Promise<void> {
    const severity = dto.type === 'campaign_alert' ? 'high' : 'low';
    const routingKey = `alert.${dto.type}.${severity}`;

    await this.rabbitmq.publishToExchange(EXCHANGE_NAMES.ALERTS_TRIGGER, routingKey, {
      room,
      ...dto,
    });

    this.logger.debug(
      `Published alert to ${EXCHANGE_NAMES.ALERTS_TRIGGER}/${routingKey} for room=${room}`
    );
  }
}
