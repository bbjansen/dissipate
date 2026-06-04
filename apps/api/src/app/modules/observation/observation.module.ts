import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventLog as Event } from '@dissipate/infrastructure/database/entities/event-log.entity';
import { Observation } from '@dissipate/infrastructure/database/entities/observation.entity';
import { Outbox } from '@dissipate/infrastructure/database/entities/outbox.entity';
import { ObservationController } from './controllers/observation.controller';
import { ObservationIngestion } from './ingestion/observation.ingestion';
import { Tier3IngestionService } from './ingestion/tier3-ingestion.service';
import { ObservationValidator } from './validators/observation.validator';
import { ObservationDedupChecker } from './dedup/observation-dedup.checker';
import { ObservationPublisher } from './publishers/observation.publisher';
import { EventRepository } from './repositories/event.repository';
import { ObservationRepository } from './repositories/observation.repository';
import { OutboxRepository } from './repositories/outbox.repository';
import { OutboxPublisherJob } from './outbox/outbox-publisher.job';
import { CollectorAuthModule } from '../collector-auth/collector-auth.module';
import { EpsilonBudgetService } from './budget/epsilon-budget.service';
import { IngestionMetrics } from './metrics/ingestion.metrics';

// E §6.7: ScheduleModule.forRoot() lives in AppModule (global). Importing
// it here would, under Nest 11, spawn a second SchedulerRegistry.
@Module({
  imports: [TypeOrmModule.forFeature([Event, Observation, Outbox]), CollectorAuthModule],
  controllers: [ObservationController],
  providers: [
    ObservationIngestion,
    Tier3IngestionService,
    ObservationValidator,
    ObservationDedupChecker,
    ObservationPublisher,
    EventRepository,
    ObservationRepository,
    OutboxRepository,
    OutboxPublisherJob,
    EpsilonBudgetService,
    IngestionMetrics,
  ],
  exports: [ObservationIngestion, EpsilonBudgetService, IngestionMetrics],
})
export class ObservationModule {}
