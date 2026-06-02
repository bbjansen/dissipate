import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Collector } from '@dissipate/infrastructure/database/entities/collector.entity';
import { Alert } from '@dissipate/infrastructure/database/entities/alert.entity';
import type { AlertPublisherRepository, PersistAlertInput } from './alert-publisher.worker';

@Injectable()
export class AlertPublisherRepo implements AlertPublisherRepository {
  constructor(
    @InjectRepository(Collector) private readonly collectorRepo: Repository<Collector>,
    @InjectRepository(Alert) private readonly alertRepo: Repository<Alert>,
  ) {}

  async getSocketRoomForCollector(entityId: string): Promise<string | null> {
    const row = await this.collectorRepo.findOne({
      where: { collector_id: entityId, active: true },
      select: ['collector_id'],
    });

    if (!row) {
      return null;
    }

    return `room:${row.collector_id}`;
  }

  async persistAlert(input: PersistAlertInput): Promise<void> {
    await this.alertRepo.insert({
      type: input.type,
      severity: input.severity,
      title: input.title,
      body: input.body,
      account_id: input.account_id,
      campaign_id: input.campaign_id,
    });
  }
}
