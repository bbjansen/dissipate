import { Module } from '@nestjs/common';
import { TopologyModule } from './topology/topology.module';
import { DeduplicationModule } from './deduplication/deduplication.module';
import { TrustScoringModule } from './trust-scoring/trust-scoring.module';
import { FedRecoverModule } from './fed-recover/fed-recover.module';
import { AlertPublisherModule } from './alert-publisher/alert-publisher.module';

@Module({
  imports: [
    TopologyModule,
    DeduplicationModule,
    TrustScoringModule,
    FedRecoverModule,
    AlertPublisherModule,
  ],
})
export class AnalysisPipelineModule {}
