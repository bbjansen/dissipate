import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { StatsController } from './stats.controller';
import { StatsRepository } from './stats.repository';
import { MaterializedViewRefresher } from './materialized-view.refresher';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [StatsController],
  providers: [StatsRepository, MaterializedViewRefresher],
})
export class StatsModule {}
