import { Injectable, Logger } from '@nestjs/common';
import { RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { BaseWorker } from '../common/base.worker';
import { ScorePushbackDto } from '../common/score-pushback.dto';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../topology/topology.module';

export interface AlertPublisherRepository {
  getSocketRoomForCollector(entityId: string): Promise<string | null>;
}

export interface ScorePushGateway {
  emitToRoom(room: string, dto: ScorePushbackDto): Promise<void>;
}

@Injectable()
export class AlertPublisherWorker extends BaseWorker {
  readonly queueName = QUEUE_NAMES.ALERT_PUSH;
  private readonly logger = new Logger(AlertPublisherWorker.name);

  constructor(
    private readonly repo: AlertPublisherRepository,
    private readonly gateway: ScorePushGateway,
  ) {
    super();
  }

  @RabbitSubscribe({
    exchange: EXCHANGE_NAMES.ALERTS_TRIGGER,
    routingKey: '#',
    queue: QUEUE_NAMES.ALERT_PUSH,
    channel: 'alert-channel',
    queueOptions: {
      durable: true,
    },
  })
  async handleAlertPush(dto: ScorePushbackDto): Promise<void> {
    const room = await this.repo.getSocketRoomForCollector(dto.entity_id);

    if (!room) {
      this.logger.warn(
        `No socket room found for entity ${dto.entity_id} (${dto.entity_type}) — collector may be disconnected`,
      );
      return;
    }

    await this.gateway.emitToRoom(room, dto);
  }
}
