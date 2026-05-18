import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitmqModule } from '../../../libs/common/rabbitmq/rabbitmq.module';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { TopologyModule } from './topology/topology.module';
import { DeduplicationModule } from './deduplication/deduplication.module';
import { TrustScoringModule } from './trust-scoring/trust-scoring.module';
import { FedRecoverModule } from './fed-recover/fed-recover.module';
import { AlertPublisherModule } from './alert-publisher/alert-publisher.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    InfrastructureModule,
    RabbitmqModule,
    TopologyModule,
    DeduplicationModule,
    TrustScoringModule,
    FedRecoverModule,
    AlertPublisherModule,
  ],
})
export class AnalysisPipelineModule {}
