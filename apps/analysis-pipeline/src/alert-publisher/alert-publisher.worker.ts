import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject } from '@nestjs/common';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { BaseWorker } from '../common/base.worker';
import { ScorePushbackDto } from '../common/score-pushback.dto';
import { QUEUE_NAMES } from '../topology/topology.module';
import { ALERT_PUBLISHER_REPO } from './alert-publisher-repo.token';
import { SCORE_PUSH_GATEWAY } from './score-push-gateway.token';

export interface PersistAlertInput {
  type: string;
  severity: string;
  title: string;
  body?: string;
  account_id?: string;
  campaign_id?: string;
}

export interface AlertPublisherRepository {
  getSocketRoomForCollector(entityId: string): Promise<string | null>;
  persistAlert(input: PersistAlertInput): Promise<void>;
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
        this.channel!.nack(msg, false, !msg.fields.redelivered);
      }
    });
    this.logger.log('AlertPublisherWorker consuming from ' + this.queueName);
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    this.channel = null;
  }

  async handleAlertPush(dto: ScorePushbackDto): Promise<void> {
    if (dto.alert_type === 'campaign_detected') {
      await this.handleCampaignDetected(dto);
      return;
    }

    const room = await this.repo.getSocketRoomForCollector(dto.entity_id);

    if (!room) {
      this.logger.warn(
        `No socket room for entity ${dto.entity_id} (${dto.entity_type}) — collector may be disconnected`,
      );
      return;
    }

    const severity = this.deriveSeverity(dto);
    const alertType = dto.entity_type === 'campaign' ? 'campaign_detected' : 'score_threshold';
    const title =
      dto.entity_type === 'campaign'
        ? `Campaign detected: ${dto.campaign?.name ?? dto.entity_id}`
        : `Score threshold exceeded for ${dto.entity_id}`;

    await this.repo.persistAlert({
      type: alertType,
      severity,
      title,
      body: `automation=${dto.scores.automation ?? 0}, coordination=${dto.scores.coordination ?? 0}`,
      account_id: dto.entity_type !== 'campaign' ? dto.entity_id : undefined,
      campaign_id: dto.entity_type === 'campaign' ? dto.entity_id : undefined,
    });

    await this.gateway.emitToRoom(room, dto);
  }

  private async handleCampaignDetected(dto: ScorePushbackDto): Promise<void> {
    const campaignId = dto.campaign?.campaign_id ?? dto.entity_id;

    await this.repo.persistAlert({
      type: 'campaign_detected',
      severity: dto.severity ?? 'high',
      title: dto.title ?? 'Campaign detected',
      body: dto.body ?? '',
      account_id: undefined,
      campaign_id: campaignId,
    });

    this.logger.log(`Campaign alert persisted: ${campaignId}`);

    // Attempt WebSocket push — campaign alerts may not have a collector room
    const room = await this.repo.getSocketRoomForCollector(dto.entity_id);
    if (room) {
      await this.gateway.emitToRoom(room, dto);
    }
  }

  private deriveSeverity(dto: ScorePushbackDto): string {
    if (dto.entity_type === 'campaign') {
      return 'high';
    }
    const automation = dto.scores.automation ?? 0;
    const coordination = dto.scores.coordination ?? 0;
    if (automation > 0.8 || coordination > 0.8) {
      return 'high';
    }
    if (automation > 0.5 || coordination > 0.5) {
      return 'medium';
    }
    return 'low';
  }
}
