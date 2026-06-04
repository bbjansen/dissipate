import { Module } from '@nestjs/common';
import { StatsController } from './stats.controller';
import { StatsRepository } from './stats.repository';
import { MaterializedViewRefresher } from './materialized-view.refresher';

// E §6.7: ScheduleModule.forRoot() lives in AppModule (global). Importing
// it here would, under Nest 11, spawn a second SchedulerRegistry.
@Module({
  imports: [],
  controllers: [StatsController],
  providers: [StatsRepository, MaterializedViewRefresher],
})
export class StatsModule {}
