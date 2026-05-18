import { Module } from '@nestjs/common';
import { TrustScoringWorker } from './trust-scoring.worker';
import { FLTrustService } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';
import { TrustScoringRepoDrizzle } from './trust-scoring-repo.drizzle';
import { TRUST_SCORING_REPO } from './trust-scoring-repo.token';

@Module({
  providers: [
    { provide: TRUST_SCORING_REPO, useClass: TrustScoringRepoDrizzle },
    TrustScoringWorker,
    FLTrustService,
    FLDetectorService,
  ],
  exports: [TrustScoringWorker],
})
export class TrustScoringModule {}
