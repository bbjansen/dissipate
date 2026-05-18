import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { StatsRepository } from './stats.repository';

@Injectable()
export class MaterializedViewRefresher {
  private readonly logger = new Logger(MaterializedViewRefresher.name);

  constructor(private readonly repo: StatsRepository) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    try {
      await this.repo.refreshMaterializedViews();
      this.logger.debug('Materialized views refreshed');
    } catch (error) {
      this.logger.error('Failed to refresh materialized views', (error as Error).stack);
    }
  }
}
