import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject } from '@nestjs/common';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { BaseWorker } from '../common/base.worker';
import { ScorePushbackDto } from '../common/score-pushback.dto';
import { QUEUE_NAMES } from '../topology/topology.module';
import { ALERT_PUBLISHER_REPO } from './alert-publisher-repo.token';
import { SCORE_PUSH_GATEWAY } from './score-push-gateway.token';

export interface AlertPublisherRepository {
  getSocketRoomForCollector(entityId: string): Promise<string | null>;
}

export interface ScorePushGateway {
  emitToRoom(room: string, dto: ScorePushbackDto): Promise<void>;
}

@Injectable()
export class AlertPublisherWorker extends BaseWorker implements OnModuleInit, OnModuleDestroy {
  readonly queueName = QUEUE_NAMES.ALERT_PUSH;
  private readonly logger = new Logger(AlertPublisherWorker.name);
  private channel: amqp.Channel | null = null;

  constructor(
    @Inject(ALERT_PUBLISHER_REPO) private readonly repo: AlertPublisherRepository,
    @Inject(SCORE_PUSH_GATEWAY) private readonly gateway: ScorePushGateway,
    private readonly rabbitmq: RabbitmqService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    this.channel = await this.rabbitmq.createConsumerChannel();
    await this.channel.prefetch(100);
    await this.channel.consume(this.queueName, async (msg) => {
      if (!msg) return;
      try {
        const dto: ScorePushbackDto = JSON.parse(msg.content.toString()) as ScorePushbackDto;
        await this.handleAlertPush(dto);
        this.channel!.ack(msg);
      } catch (err) {
        this.logger.error(`AlertPublisherWorker error: ${(err as Error).message}`);
        this.channel!.nack(msg, false, false);
      }
    });
    this.logger.log('AlertPublisherWorker consuming from ' + this.queueName);
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    this.channel = null;
  }

  async handleAlertPush(dto: ScorePushbackDto): Promise<void> {
    const room = await this.repo.getSocketRoomForCollector(dto.entity_id);

    if (!room) {
      this.logger.warn(
        `No socket room for entity ${dto.entity_id} (${dto.entity_type}) — collector may be disconnected`,
      );
      return;
    }

    await this.gateway.emitToRoom(room, dto);
  }
}
